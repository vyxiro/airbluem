import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../models.dart';
import '../main.dart' show airbluemPlayerRouteOpen;
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../tv/app_focus.dart';
import '../tv/tv_device.dart';

class NativePlayerScreen extends StatefulWidget {
  final MediaItem item;
  final List<StreamSource> streams;
  final int initialStreamIdx;
  final EpisodeItem? episode;
  final StoreService store;
  final int startSec;

  const NativePlayerScreen({
    super.key,
    required this.item,
    required this.streams,
    required this.store,
    this.initialStreamIdx = 0,
    this.episode,
    this.startSec = 0,
  });

  @override
  State<NativePlayerScreen> createState() => _NativePlayerScreenState();
}

class _NativePlayerScreenState extends State<NativePlayerScreen> {
  late final Player _player;
  late final VideoController _controller;

  late List<StreamSource> _streams;
  int _streamIdx = 0;
  bool _usingProxy = false;
  final Set<String> _triedTargets = {};

  bool _hudVisible = true;
  bool _controlsExpanded = false;
  bool _locked = false;
  bool _buffering = true;
  bool _playing = true;
  bool _showStats = false;
  bool _retryingFresh = false;
  bool _hasStartedPlayback = false;
  int _lastGoodPosSec = 0;
  int _pendingResumeSec = 0;
  int _openEpoch = 0;
  bool _isSwitching = false;
  bool _prewarmedNextEp = false;
  Timer? _resumeSeekTimer;
  bool _slowSeekHint = false;
  Timer? _slowSeekTimer;
  double? _dragMs;
  int _pendingSeekDeltaSec = 0;
  Timer? _seekDebounceTimer;
  Duration _position = Duration.zero;
  Duration _duration = Duration.zero;
  Duration _buffer = Duration.zero;
  BoxFit _fit = BoxFit.contain;
  double _speed = 1.0;
  double _subDelaySec = 0.0;
  String _osd = '';
  Timer? _osdTimer;
  Timer? _stallTimer;
  List<RemoteSubtitle> _onlineSubs = [];
  List<SkipSegment> _skipSegments = [];
  String? _activeOnlineSubUrl;
  String? _errorMsg;
  Timer? _hideTimer;
  Timer? _saveTimer;
  Timer? _nextEpTimer;
  int _nextEpCountdown = 0;
  bool _loadingNextEp = false;
  final FocusNode _focusNode = FocusNode();
  final List<StreamSubscription<dynamic>> _subs = [];
  String? _forcedOrientation; // null | 'portrait' | 'landscape'

  String? get _episodeKey =>
      widget.episode != null ? '${widget.item.id}:s${widget.episode!.season}:e${widget.episode!.episode}' : null;

  EpisodeItem? _findNextEpisode() {
    final ep = widget.episode;
    if (ep == null || widget.item.episodes.isEmpty) return null;
    final sorted = List<EpisodeItem>.from(widget.item.episodes)
      ..sort((a, b) => a.season != b.season ? a.season.compareTo(b.season) : a.episode.compareTo(b.episode));
    final idx = sorted.indexWhere((e) => e.season == ep.season && e.episode == ep.episode);
    if (idx < 0 || idx + 1 >= sorted.length) return null;
    return sorted[idx + 1];
  }

  void _startNextEpisodeCountdown() {
    if (!widget.store.settings.autoPlayNext || _nextEpTimer != null) return;
    if (_findNextEpisode() == null) return;
    setState(() => _nextEpCountdown = 5);
    _nextEpTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      if (_nextEpCountdown <= 1) {
        t.cancel();
        _nextEpTimer = null;
        _playNextEpisode();
      } else {
        setState(() => _nextEpCountdown--);
      }
    });
  }

  void _cancelNextEpisodeCountdown() {
    _nextEpTimer?.cancel();
    _nextEpTimer = null;
    if (mounted) setState(() => _nextEpCountdown = 0);
  }

  Future<void> _playNextEpisode() async {
    final nextEp = _findNextEpisode();
    if (nextEp == null || _loadingNextEp) return;
    _cancelNextEpisodeCountdown();
    setState(() => _loadingNextEp = true);
    _showOsd('Loading S${nextEp.season} E${nextEp.episode}…');
    final list = await AirBluemApi.fetchRealStreams(
      item: widget.item,
      episode: nextEp,
      serverUrl: widget.store.settings.serverUrl,
      qualityProfile: widget.store.settings.qualityProfile,
      customAddons: widget.store.settings.customAddons,
      debridProvider: widget.store.settings.debridProvider,
      debridApiKey: widget.store.settings.debridApiKey,
    );
    if (!mounted) return;
    setState(() => _loadingNextEp = false);
    if (list.isEmpty) {
      _showOsd('No mirror found for E${nextEp.episode}');
      return;
    }
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => NativePlayerScreen(
          item: widget.item,
          streams: list,
          episode: nextEp,
          store: widget.store,
          startSec: 0,
        ),
      ),
    );
  }

  KeyEventResult _handleKeyEvent(FocusNode _, KeyEvent event) {
    if (event is! KeyDownEvent) return KeyEventResult.ignored;
    final key = event.logicalKey;
    if (key == LogicalKeyboardKey.space ||
        key == LogicalKeyboardKey.enter ||
        key == LogicalKeyboardKey.select ||
        key == LogicalKeyboardKey.mediaPlayPause) {
      if (!_hudVisible) {
        _wakeHud();
      } else {
        HapticFeedback.lightImpact();
        _player.playOrPause();
        _scheduleHideHud();
      }
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.arrowLeft && !_locked) {
      _queueRelativeSeek(-10);
      _wakeHud();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.arrowRight && !_locked) {
      _queueRelativeSeek(10);
      _wakeHud();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.mediaRewind && !_locked) {
      _queueRelativeSeek(-15);
      _wakeHud();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.mediaFastForward && !_locked) {
      _queueRelativeSeek(15);
      _wakeHud();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.channelUp && _streams.length > 1) {
      _triedTargets.clear();
      _openStream((_streamIdx + 1) % _streams.length, resumeSec: _lastGoodPosSec, isManualSwitch: true);
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.arrowUp || key == LogicalKeyboardKey.arrowDown) {
      _wakeHud();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.escape || key == LogicalKeyboardKey.goBack) {
      Navigator.pop(context);
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  void initState() {
    super.initState();
    airbluemPlayerRouteOpen.value = true;
    _streams = List<StreamSource>.from(widget.streams);
    _streamIdx = widget.initialStreamIdx.clamp(0, _streams.isEmpty ? 0 : _streams.length - 1);
    _speed = widget.store.settings.defaultPlaybackSpeed;
    WakelockPlus.enable();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    _applyDefaultOrientation();

    final bufBytes = widget.store.settings.qualityProfile == 'data_saver'
        ? 16 * 1024 * 1024
        : 64 * 1024 * 1024;
    _player = Player(
      configuration: PlayerConfiguration(bufferSize: bufBytes, libass: true),
    );
    _controller = VideoController(
      _player,
      configuration: const VideoControllerConfiguration(enableHardwareAcceleration: true),
    );

    _subs.add(_player.stream.playing.listen((p) {
      if (mounted) setState(() => _playing = p);
    }));
    _subs.add(_player.stream.buffering.listen((b) {
      if (!mounted) return;
      setState(() {
        _buffering = b;
        if (!b) _slowSeekHint = false;
      });
      if (b && _hasStartedPlayback) {
        _slowSeekTimer?.cancel();
        _slowSeekTimer = Timer(const Duration(seconds: 7), () {
          if (mounted && _buffering && _errorMsg == null && _streams.length > 1) {
            setState(() => _slowSeekHint = true);
          }
        });
      } else {
        _slowSeekTimer?.cancel();
      }
      if (!b && _duration.inSeconds > 0) {
        _stallTimer?.cancel();
      }
    }));
    _subs.add(_player.stream.position.listen((pos) {
      if (!mounted || _isSwitching) return;
      if (pos.inMilliseconds > 500) {
        _stallTimer?.cancel();
        _hasStartedPlayback = true;
        // Only unlock saved good position once playback is actually near the resumed target
        if (_pendingResumeSec <= 0 && pos.inSeconds > 0) {
          _lastGoodPosSec = pos.inSeconds;
        } else if (_pendingResumeSec > 0 && (pos.inSeconds - _pendingResumeSec).abs() <= 20) {
          _pendingResumeSec = 0;
          _lastGoodPosSec = pos.inSeconds;
        }
      }
      if (_dragMs == null) {
        setState(() => _position = pos);
      }
    }));
    _subs.add(_player.stream.duration.listen((dur) {
      if (!mounted || _isSwitching) return;
      if (dur.inSeconds > 0) {
        _stallTimer?.cancel();
        // ONE clean delayed post-open seek (no duplicate start:+seek collision!)
        if (_pendingResumeSec > 5 && _pendingResumeSec < dur.inSeconds - 2) {
          final targetSec = _pendingResumeSec;
          final myEpoch = _openEpoch;
          _lastGoodPosSec = targetSec;
          _resumeSeekTimer?.cancel();
          _resumeSeekTimer = Timer(const Duration(milliseconds: 280), () {
            if (!mounted || myEpoch != _openEpoch || _pendingResumeSec != targetSec) return;
            _pendingResumeSec = 0;
            // Skip seek if the stream already landed near the target timestamp
            if ((_player.state.position.inSeconds - targetSec).abs() > 12) {
              _player.seek(Duration(seconds: targetSec));
            }
          });
        } else if (dur.inSeconds > 5 && _pendingResumeSec > 0) {
          _pendingResumeSec = 0;
        }
      }
      setState(() => _duration = dur);
    }));
    _subs.add(_player.stream.buffer.listen((buf) {
      if (mounted) setState(() => _buffer = buf);
    }));
    _subs.add(_player.stream.error.listen((err) {
      if (!mounted || err.isEmpty) return;
      _onPlayerError(err);
    }));
    _subs.add(_player.stream.completed.listen((done) {
      if (mounted && done) _startNextEpisodeCountdown();
    }));

    _applyMpvPreferences();
    _openStream(_streamIdx, resumeSec: widget.startSec);
    _loadOnlineSubtitles();
    _loadSkipSegments();
    _scheduleHideHud();
    _saveTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (_duration.inSeconds > 15 && _position.inSeconds > 3) {
        widget.store.saveProgress(
          widget.item,
          _position.inSeconds,
          _duration.inSeconds,
          episodeKey: _episodeKey,
        );
        // Background-prewarm next episode at 85% progress for zero-wait binge transitions!
        if (!_prewarmedNextEp && _position.inSeconds / _duration.inSeconds >= 0.85) {
          final nextEp = _findNextEpisode();
          if (nextEp != null) {
            _prewarmedNextEp = true;
            AirBluemApi.prewarmStreams(
              item: widget.item,
              episode: nextEp,
              serverUrl: widget.store.settings.serverUrl,
            );
          }
        }
      }
    });
  }

  void _applyDefaultOrientation() {
    final pref = widget.store.settings.defaultOrientation;
    if (pref == 'portrait') {
      _forcedOrientation = 'portrait';
      SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    } else if (pref == 'landscape') {
      _forcedOrientation = 'landscape';
      SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    } else {
      _forcedOrientation = null;
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.portraitUp,
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
    }
  }

  void _toggleOrientation(BuildContext context) {
    HapticFeedback.selectionClick();
    final isLandscape = MediaQuery.of(context).orientation == Orientation.landscape;
    if (isLandscape) {
      setState(() => _forcedOrientation = 'portrait');
      SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
      _showOsd('Portrait Mode');
    } else {
      setState(() => _forcedOrientation = 'landscape');
      SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
      _showOsd('Landscape Mode');
    }
  }

  Future<void> _applyMpvPreferences() async {
    try {
      final np = _player.platform as dynamic;
      final s = widget.store.settings;
      // Profile-tuned fast start & seeking (instant frame 1 + rock-solid 1GB TV RAM budget!)
      final qp = widget.store.settings.qualityProfile;
      await np.setProperty('cache', 'yes');
      await np.setProperty('cache-pause-wait', '1');
      await np.setProperty('cache-secs', qp == 'data_saver' ? '12' : qp == 'tv_hq' ? '35' : '25');
      await np.setProperty('demuxer-readahead-secs', qp == 'data_saver' ? '8' : qp == 'tv_hq' ? '30' : '20');
      await np.setProperty('demuxer-seekable-cache', 'yes');
      await np.setProperty('demuxer-max-bytes', qp == 'data_saver' ? '16777216' : qp == 'tv_hq' ? '100663296' : '67108864');
      await np.setProperty('hr-seek', 'no');
      if (s.crispEnhancer) {
        await np.setProperty('contrast', '6');
        await np.setProperty('saturation', '7');
        await np.setProperty('gamma', '2');
      }
      await np.setProperty('sub-font-size', s.subFontSize.round().toString());
      await np.setProperty('sub-color', s.subColor);
      final alphaHex = (s.subBgOpacity.clamp(0.0, 1.0) * 255).round().toRadixString(16).padLeft(2, '0');
      await np.setProperty('sub-back-color', '#${alphaHex}000000');
      if (_subDelaySec.abs() >= 0.05) {
        await np.setProperty('sub-delay', _subDelaySec.toStringAsFixed(1));
      }
    } catch (_) {
      // safe fallback
    }
  }

  void _performSeek(Duration target) {
    final maxSec = _duration.inSeconds;
    var sec = target.inSeconds;
    if (sec < 0) sec = 0;
    if (maxSec > 2 && sec > maxSec - 1) sec = maxSec - 1;
    _lastGoodPosSec = sec;
    _pendingResumeSec = 0;
    _stallTimer?.cancel();
    setState(() {
      _position = Duration(seconds: sec);
      _errorMsg = null;
    });
    _player.seek(Duration(seconds: sec));
    _scheduleHideHud();
  }

  void _queueRelativeSeek(int deltaSec) {
    HapticFeedback.lightImpact();
    _pendingSeekDeltaSec += deltaSec;
    final sign = _pendingSeekDeltaSec >= 0 ? '+' : '';
    _showOsd('$sign${_pendingSeekDeltaSec}s');
    _seekDebounceTimer?.cancel();
    _seekDebounceTimer = Timer(const Duration(milliseconds: 240), () {
      if (!mounted) return;
      final d = _pendingSeekDeltaSec;
      _pendingSeekDeltaSec = 0;
      if (d == 0) return;
      final baseSec = _lastGoodPosSec > 0 ? _lastGoodPosSec : _position.inSeconds;
      _performSeek(Duration(seconds: baseSec + d));
    });
  }

  void _onPlayerError(String rawErr) {
    if (_isSwitching) return;
    final err = rawErr.toLowerCase();
    // Ignore benign / transient libmpv notifications triggered while scrubbing or loading subtitles
    if (err.contains('subtitle') ||
        err.contains('sub-add') ||
        err.contains('font') ||
        err.contains('demuxer') ||
        err.contains('seek') ||
        err.contains('interrupted') ||
        err.contains('eof')) {
      return;
    }
    // NEVER auto-switch mirrors once playback has started — keeps you on your exact mirror & timestamp!
    // If buffering stalls >12s, a manual "Switch Mirror" pill appears instead.
    if (_hasStartedPlayback) {
      if (mounted && _streams.length > 1) setState(() => _slowSeekHint = true);
      return;
    }
    _handleOpenFailure(rawErr);
  }

  void _showOsd(String text) {
    _osdTimer?.cancel();
    if (!mounted) return;
    setState(() => _osd = text);
    _osdTimer = Timer(const Duration(milliseconds: 1400), () {
      if (mounted) setState(() => _osd = '');
    });
  }

  void _armStallFailover() {
    _stallTimer?.cancel();
    _stallTimer = Timer(const Duration(seconds: 14), () {
      if (!mounted) return;
      // Only auto-switch during initial open (never interrupt an already-playing video after a seek!)
      if (!_hasStartedPlayback && _duration == Duration.zero && _buffering && _errorMsg == null) {
        _handleOpenFailure('timeout');
      }
    });
  }

  Future<void> _openStream(int idx, {String? explicitTarget, int resumeSec = 0, bool isManualSwitch = false}) async {
    if (_streams.isEmpty) {
      setState(() {
        _buffering = false;
        _errorMsg = 'No verified mirrors available for this title right now.';
      });
      return;
    }
    final myEpoch = ++_openEpoch;
    final safeIdx = idx.clamp(0, _streams.length - 1);
    final src = _streams[safeIdx];
    final candidates = src.playbackCandidates();
    var target = explicitTarget ?? (candidates.isNotEmpty ? candidates.first : src.url);
    final isProxy = target.contains('/api/proxy');
    // Request direct open-CDN video segments on initial proxy attempt;
    // explicit fallback retries omit native=1 to use full proxy if user's ISP blocks the segment host.
    if (isProxy && explicitTarget == null && !target.contains('native=1')) {
      target = '$target${target.contains('?') ? '&' : '?'}native=1';
    }
    final safeResume = resumeSec > 5 ? resumeSec : _lastGoodPosSec;
    final wasAlreadyActive = _hasStartedPlayback || _duration > Duration.zero;

    _triedTargets.add(target);
    _stallTimer?.cancel();
    _slowSeekTimer?.cancel();
    _resumeSeekTimer?.cancel();
    _pendingResumeSec = safeResume > 5 ? safeResume : 0;
    _lastGoodPosSec = safeResume > 5 ? safeResume : 0;
    _hasStartedPlayback = false;
    _isSwitching = wasAlreadyActive;

    setState(() {
      _streamIdx = safeIdx;
      _usingProxy = isProxy;
      _errorMsg = null;
      _buffering = true;
      _slowSeekHint = false;
      _duration = Duration.zero;
      _buffer = Duration.zero;
      if (safeResume > 5) _position = Duration(seconds: safeResume);
    });
    if (isManualSwitch) _showOsd('Switching to ${src.quality}…');

    // Cleanly stop active hardware decoder (VideoToolbox / MediaCodec) before opening the new mirror
    // so switching quality never leaves a frozen black video texture!
    if (wasAlreadyActive) {
      try {
        await _player.stop().timeout(const Duration(milliseconds: 900));
      } catch (_) {}
      if (!mounted || myEpoch != _openEpoch) return;
      await Future<void>.delayed(const Duration(milliseconds: 60));
      if (!mounted || myEpoch != _openEpoch) return;
    }

    _isSwitching = false;
    // Never pass start: AND run duration.listen seek together — pick ONE clean resume path!
    final useInitialStart = !isProxy && safeResume > 5;
    if (useInitialStart) _pendingResumeSec = 0;

    await _player.open(
      Media(
        target,
        httpHeaders: isProxy ? const {} : src.headers,
        start: useInitialStart ? Duration(seconds: safeResume) : null,
      ),
      play: true,
    );
    if (!mounted || myEpoch != _openEpoch) return;
    if (_speed != 1.0) await _player.setRate(_speed);
    // Re-apply Crisp Mode & subtitle preferences on fresh decoder open
    unawaited(_applyMpvPreferences());
    _armStallFailover();
  }

  void _handleOpenFailure(String reason) {
    _stallTimer?.cancel();
    if (_streams.isEmpty) return;
    final resumeAt = _lastGoodPosSec > 5 ? _lastGoodPosSec : _position.inSeconds;

    // 1. Try alternate route (Direct <-> Proxy) on the current mirror first
    final cur = _streams[_streamIdx];
    for (final alt in cur.playbackCandidates()) {
      if (!_triedTargets.contains(alt)) {
        final nextProxy = alt.contains('/api/proxy');
        _showOsd(nextProxy ? 'Using Proxy Shield…' : 'Trying direct route…');
        _openStream(_streamIdx, explicitTarget: alt, resumeSec: resumeAt);
        return;
      }
    }

    // 2. Silently auto-failover to the next untried mirror/candidate (preserving exact timestamp!)
    for (var i = 0; i < _streams.length; i++) {
      for (final candidate in _streams[i].playbackCandidates()) {
        if (!_triedTargets.contains(candidate)) {
          _showOsd('Switching to ${_streams[i].quality} mirror…');
          _openStream(i, explicitTarget: candidate, resumeSec: resumeAt);
          return;
        }
      }
    }

    // 3. All mirrors exhausted — show a clean human-readable message (NEVER leak raw token URLs)
    setState(() {
      _buffering = false;
      _errorMsg =
          'All ${_streams.length} mirrors failed to respond right now. Check your connection or tap Retry Fresh Scan.';
    });
  }

  Future<void> _retryFreshScan() async {
    setState(() {
      _retryingFresh = true;
      _errorMsg = null;
      _buffering = true;
    });
    final fresh = await AirBluemApi.fetchRealStreams(
      item: widget.item,
      episode: widget.episode,
      serverUrl: widget.store.settings.serverUrl,
      qualityProfile: widget.store.settings.qualityProfile,
      customAddons: widget.store.settings.customAddons,
      debridProvider: widget.store.settings.debridProvider,
      debridApiKey: widget.store.settings.debridApiKey,
      forceRefresh: true,
    );
    if (!mounted) return;
    _triedTargets.clear();
    setState(() {
      _retryingFresh = false;
      if (fresh.isNotEmpty) _streams = fresh;
    });
    if (fresh.isNotEmpty) {
      _openStream(0, resumeSec: _lastGoodPosSec > 5 ? _lastGoodPosSec : _position.inSeconds);
    } else {
      setState(() {
        _buffering = false;
        _errorMsg = 'No responsive mirror found yet. Please try again in a moment.';
      });
    }
  }

  Future<void> _loadOnlineSubtitles() async {
    final list = await AirBluemApi.fetchSubtitles(
      widget.item,
      episode: widget.episode,
      preferredLang: widget.store.settings.preferredSubLang,
    );
    if (mounted) setState(() => _onlineSubs = list);
  }

  Future<void> _loadSkipSegments() async {
    if (widget.episode == null || !widget.item.imdbId.startsWith('tt')) return;
    final list = await AirBluemApi.fetchSkipSegments(
      widget.item.imdbId,
      widget.episode!.season,
      widget.episode!.episode,
    );
    if (mounted) setState(() => _skipSegments = list);
  }

  void _scheduleHideHud() {
    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(seconds: 4), () {
      if (mounted && _playing && !_locked && !_controlsExpanded) setState(() => _hudVisible = false);
    });
  }

  void _wakeHud() {
    setState(() => _hudVisible = true);
    _scheduleHideHud();
  }

  Future<void> _applySubDelay(double nextDelay) async {
    final clamped = (nextDelay * 10).round() / 10.0;
    setState(() => _subDelaySec = clamped);
    _showOsd('Subtitle Sync ${clamped >= 0 ? '+' : ''}${clamped.toStringAsFixed(1)}s');
    try {
      final np = _player.platform as dynamic;
      await np.setProperty('sub-delay', clamped.toStringAsFixed(1));
    } catch (_) {
      // safe fallback
    }
  }

  void _showAudioSubsSheet() {
    final audioTracks = _player.state.tracks.audio;
    final subTracks = _player.state.tracks.subtitle;

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF508080E),
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => DraggableScrollableSheet(
          initialChildSize: 0.68,
          minChildSize: 0.38,
          maxChildSize: 0.92,
          expand: false,
          builder: (_, scrollCtrl) => ListView(
            controller: scrollCtrl,
            padding: const EdgeInsets.all(18),
            children: [
              Center(child: Container(width: 42, height: 4, decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(99)))),
              const SizedBox(height: 14),
              const Text('AUDIO TRACKS (libmpv)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted, letterSpacing: 1)),
              const SizedBox(height: 8),
              for (final tr in audioTracks.where((t) => t.id != 'no'))
                ListTile(
                  dense: true,
                  leading: Icon(
                    _player.state.track.audio.id == tr.id ? Icons.check_circle_rounded : Icons.audiotrack_rounded,
                    color: _player.state.track.audio.id == tr.id ? AirBluemTheme.primary : AirBluemTheme.textMuted,
                  ),
                  title: Text(
                    [tr.title, tr.language, tr.codec].whereType<String>().where((e) => e.isNotEmpty).join(' · ').ifEmpty('Audio ${tr.id}'),
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
                  ),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    _player.setAudioTrack(tr);
                    setSheetState(() {});
                    Navigator.pop(ctx);
                  },
                ),
              const Divider(color: AirBluemTheme.border, height: 24),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('SUBTITLE SYNC: ${_subDelaySec >= 0 ? '+' : ''}${_subDelaySec.toStringAsFixed(1)}s',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Colors.white)),
                  if (_subDelaySec.abs() >= 0.05)
                    TextButton(
                      onPressed: () async {
                        await _applySubDelay(0);
                        setSheetState(() {});
                      },
                      child: const Text('Reset', style: TextStyle(color: AirBluemTheme.primary)),
                    ),
                ],
              ),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final d in [-2.0, -0.5, -0.1, 0.1, 0.5, 2.0])
                    ActionChip(
                      label: Text('${d > 0 ? '+' : ''}${d}s', style: const TextStyle(fontSize: 11.5)),
                      backgroundColor: AirBluemTheme.surface2,
                      onPressed: () async {
                        await _applySubDelay(_subDelaySec + d);
                        setSheetState(() {});
                      },
                    ),
                ],
              ),
              const SizedBox(height: 14),
              const Text('EMBEDDED & ONLINE SUBTITLES', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted, letterSpacing: 1)),
              const SizedBox(height: 6),
              ListTile(
                dense: true,
                leading: const Icon(Icons.subtitles_off_rounded, color: AirBluemTheme.textMuted),
                title: const Text('Off', style: TextStyle(color: Colors.white)),
                onTap: () {
                  _player.setSubtitleTrack(SubtitleTrack.no());
                  setState(() => _activeOnlineSubUrl = null);
                  Navigator.pop(ctx);
                },
              ),
              for (final st in subTracks.where((t) => t.id != 'no' && t.id != 'auto'))
                ListTile(
                  dense: true,
                  leading: Icon(Icons.closed_caption_rounded, color: _player.state.track.subtitle.id == st.id ? AirBluemTheme.primary : AirBluemTheme.textMuted),
                  title: Text(
                    [st.title, st.language].whereType<String>().where((e) => e.isNotEmpty).join(' · ').ifEmpty('Track ${st.id}'),
                    style: const TextStyle(color: Colors.white),
                  ),
                  onTap: () {
                    _player.setSubtitleTrack(st);
                    Navigator.pop(ctx);
                  },
                ),
              for (final sub in _onlineSubs)
                ListTile(
                  dense: true,
                  leading: Icon(
                    _activeOnlineSubUrl == sub.url ? Icons.check_circle_rounded : Icons.subtitles_rounded,
                    color: _activeOnlineSubUrl == sub.url ? AirBluemTheme.primary : AirBluemTheme.secondary,
                  ),
                  title: Text(sub.label, style: const TextStyle(color: Colors.white, fontSize: 13)),
                  onTap: () async {
                    await _player.setSubtitleTrack(SubtitleTrack.uri(sub.url, title: sub.label, language: sub.lang));
                    setState(() => _activeOnlineSubUrl = sub.url);
                    if (ctx.mounted) Navigator.pop(ctx);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _showQualitySheet() {
    final videoTracks = _player.state.tracks.video
        .where((v) => v.id != 'no' && v.id != 'auto' && ((v.h ?? 0) > 0 || (v.w ?? 0) > 0))
        .toList();
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF508080E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.all(18),
        children: [
          if (videoTracks.length > 1) ...[
            const Text('INSTANT QUALITY (ZERO RELOAD)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AirBluemTheme.secondary, letterSpacing: 1)),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                ChoiceChip(
                  label: const Text('Auto'),
                  selected: _player.state.track.video.id == 'auto',
                  selectedColor: AirBluemTheme.primary,
                  backgroundColor: AirBluemTheme.surface2,
                  onSelected: (_) {
                    _player.setVideoTrack(VideoTrack.auto());
                    Navigator.pop(ctx);
                    _showOsd('Quality: Auto');
                  },
                ),
                for (final vt in videoTracks)
                  ChoiceChip(
                    label: Text(vt.h != null && vt.h! > 0 ? '${vt.h}p' : '${vt.w}w'),
                    selected: _player.state.track.video.id == vt.id,
                    selectedColor: AirBluemTheme.primary,
                    backgroundColor: AirBluemTheme.surface2,
                    onSelected: (_) {
                      _player.setVideoTrack(vt);
                      Navigator.pop(ctx);
                      _showOsd('Quality: ${vt.h ?? vt.w}p');
                    },
                  ),
              ],
            ),
            const Divider(color: AirBluemTheme.border, height: 22),
          ],
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('MIRRORS & SERVERS', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted, letterSpacing: 1)),
              TextButton.icon(
                onPressed: () {
                  Navigator.pop(ctx);
                  _retryFreshScan();
                },
                icon: const Icon(Icons.refresh_rounded, size: 15, color: AirBluemTheme.primary),
                label: const Text('Fresh Scan', style: TextStyle(fontSize: 12, color: AirBluemTheme.primary)),
              ),
            ],
          ),
          const SizedBox(height: 6),
          for (var i = 0; i < _streams.length; i++)
            ListTile(
              leading: Icon(
                i == _streamIdx ? Icons.check_circle_rounded : Icons.high_quality_rounded,
                color: i == _streamIdx ? AirBluemTheme.primary : AirBluemTheme.textMuted,
              ),
              title: Text('${_streams[i].quality} · ${_streams[i].provider}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
              subtitle: Text(
                [
                  if (_streams[i].latencyMs != null) '${_streams[i].latencyMs}ms',
                  if (_streams[i].languages.isNotEmpty) _streams[i].languages.join('/'),
                  if (_streams[i].prefersProxy) 'Proxy Shield',
                ].join(' · '),
                style: const TextStyle(color: AirBluemTheme.textSubtle, fontSize: 12),
              ),
              onTap: () {
                final cur = _lastGoodPosSec > 5 ? _lastGoodPosSec : _position.inSeconds;
                Navigator.pop(ctx);
                _triedTargets.clear();
                _openStream(i, resumeSec: cur, isManualSwitch: true);
              },
            ),
        ],
      ),
    );
  }

  String _fmt(Duration d) {
    final h = d.inHours;
    final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    return h > 0 ? '$h:$m:$s' : '$m:$s';
  }

  String _displayTitle() {
    if (widget.episode != null) {
      final ep = widget.episode!;
      final rawName = ep.name.trim();
      final isGeneric = rawName.isEmpty ||
          RegExp(r'^(?:s\d+\s*)?e(?:p(?:isode)?)?\s*\d+$', caseSensitive: false).hasMatch(rawName) ||
          rawName.toLowerCase() == 's${ep.season} e${ep.episode}';
      return '${widget.item.title} · S${ep.season} E${ep.episode}${isGeneric ? '' : ' · $rawName'}';
    }
    return widget.item.title;
  }

  @override
  void dispose() {
    airbluemPlayerRouteOpen.value = false;
    if (_duration.inSeconds > 15 && _position.inSeconds > 3) {
      widget.store.saveProgress(
        widget.item,
        _position.inSeconds,
        _duration.inSeconds,
        episodeKey: _episodeKey,
      );
    }
    _hideTimer?.cancel();
    _saveTimer?.cancel();
    _osdTimer?.cancel();
    _stallTimer?.cancel();
    _slowSeekTimer?.cancel();
    _resumeSeekTimer?.cancel();
    _nextEpTimer?.cancel();
    _seekDebounceTimer?.cancel();
    _focusNode.dispose();
    for (final s in _subs) {
      s.cancel();
    }
    _player.dispose();
    WakelockPlus.disable();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp, DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    super.dispose();
  }

  Widget _buildGlassPillControls(BuildContext context, StreamSource? curSrc, double posMs, double maxMs) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (_controlsExpanded)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _pillAction(Icons.subtitles_rounded, 'Audio & Subs', _showAudioSubsSheet),
                  const SizedBox(width: 8),
                  _pillAction(Icons.high_quality_rounded, curSrc?.quality ?? 'Mirrors', _showQualitySheet),
                  const SizedBox(width: 8),
                  _pillAction(Icons.speed_rounded, '${_speed}x', () {
                    const speeds = [0.75, 1.0, 1.25, 1.5, 2.0];
                    final next = speeds[(speeds.indexOf(_speed) + 1) % speeds.length];
                    setState(() => _speed = next);
                    _player.setRate(next);
                    _showOsd('Speed ${next}x');
                  }),
                  const SizedBox(width: 8),
                  _pillAction(Icons.info_outline_rounded, _showStats ? 'Hide Info' : 'Info', () => setState(() => _showStats = !_showStats)),
                  if (_findNextEpisode() != null) ...[
                    const SizedBox(width: 8),
                    _pillAction(Icons.skip_next_rounded, _loadingNextEp ? 'Loading…' : 'Next Ep', _playNextEpisode),
                  ],
                ],
              ),
            ),
          ),
        // Crisp seek bar: previews locally during drag, fires ONE clean seek on release (zero mirror thrash!)
        SliderTheme(
          data: SliderTheme.of(context).copyWith(
            trackHeight: 4,
            thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6.5),
            overlayShape: const RoundSliderOverlayShape(overlayRadius: 13),
            activeTrackColor: Colors.white,
            inactiveTrackColor: Colors.white24,
            thumbColor: AirBluemTheme.primary,
          ),
          child: Slider(
            value: (_dragMs ?? posMs).clamp(0.0, maxMs),
            max: maxMs,
            onChangeStart: (v) {
              _hideTimer?.cancel();
              setState(() => _dragMs = v);
            },
            onChanged: (v) {
              setState(() => _dragMs = v);
            },
            onChangeEnd: (v) {
              setState(() => _dragMs = null);
              _performSeek(Duration(milliseconds: v.toInt()));
            },
          ),
        ),
        const SizedBox(height: 4),
        // Sleek floating bottom glass pill dock
        Row(
          children: [
            // Left: Play/Pause circle + Timestamp
            GestureDetector(
              onTap: () {
                HapticFeedback.lightImpact();
                _player.playOrPause();
                _scheduleHideHud();
              },
              child: Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.black.withValues(alpha: 0.72),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
                ),
                child: Icon(_playing ? Icons.pause_rounded : Icons.play_arrow_rounded, color: Colors.white, size: 26),
              ),
            ),
            const SizedBox(width: 10),
            Text(
              '${_fmt(_dragMs != null ? Duration(milliseconds: _dragMs!.toInt()) : _position)} / ${_fmt(_duration)}',
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white, fontFeatures: [FontFeature.tabularFigures()]),
            ),
            const Spacer(),
            // Right glass pill: Expand (<), Lock, Rotate (Portrait <-> Landscape), Aspect/Fit
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(99),
                border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'More controls',
                    onPressed: () {
                      setState(() => _controlsExpanded = !_controlsExpanded);
                      _scheduleHideHud();
                    },
                    icon: Icon(_controlsExpanded ? Icons.chevron_right_rounded : Icons.chevron_left_rounded, color: Colors.white, size: 22),
                  ),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: _locked ? 'Unlock' : 'Lock',
                    onPressed: () => setState(() => _locked = !_locked),
                    icon: Icon(_locked ? Icons.lock_rounded : Icons.lock_open_rounded, color: Colors.white, size: 20),
                  ),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'Rotate Portrait / Landscape',
                    onPressed: () => _toggleOrientation(context),
                    icon: Icon(
                      _forcedOrientation == null ? Icons.screen_rotation_rounded : Icons.screen_lock_rotation_rounded,
                      color: AirBluemTheme.primary,
                      size: 20,
                    ),
                  ),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'Aspect Ratio',
                    onPressed: () {
                      const fits = [BoxFit.contain, BoxFit.cover, BoxFit.fill];
                      final next = fits[(fits.indexOf(_fit) + 1) % fits.length];
                      setState(() => _fit = next);
                      _showOsd('Aspect: ${next.name.toUpperCase()}');
                    },
                    icon: const Icon(Icons.picture_in_picture_alt_rounded, color: Colors.white, size: 20),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _pillAction(IconData icon, String label, VoidCallback onTap) => AirBluemFocusable(
        borderRadius: BorderRadius.circular(99),
        sakuraGlow: true,
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          decoration: BoxDecoration(
            color: Colors.black.withValues(alpha: 0.78),
            borderRadius: BorderRadius.circular(99),
            border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 15, color: AirBluemTheme.primary),
              const SizedBox(width: 6),
              Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
            ],
          ),
        ),
      );

  Widget _buildErrorCard() => Center(
        child: Container(
          padding: const EdgeInsets.all(22),
          margin: const EdgeInsets.all(24),
          decoration: AirBluemTheme.glassCard(radius: 18, borderColor: AirBluemTheme.danger),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.wifi_off_rounded, color: AirBluemTheme.danger, size: 32),
              const SizedBox(height: 10),
              const Text('Stream Unavailable', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Colors.white)),
              const SizedBox(height: 6),
              Text(_errorMsg ?? '', maxLines: 3, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted)),
              const SizedBox(height: 16),
              Wrap(
                spacing: 10,
                runSpacing: 8,
                alignment: WrapAlignment.center,
                children: [
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(backgroundColor: AirBluemTheme.primary),
                    onPressed: _retryingFresh ? null : _retryFreshScan,
                    icon: _retryingFresh
                        ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.refresh_rounded, color: Colors.white, size: 18),
                    label: const Text('Retry Fresh Scan', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                  ),
                  if (_streams.length > 1)
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(side: const BorderSide(color: AirBluemTheme.borderStrong)),
                      onPressed: _showQualitySheet,
                      child: const Text('Choose Mirror', style: TextStyle(color: Colors.white)),
                    ),
                ],
              ),
            ],
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final curSrc = _streams.isNotEmpty ? _streams[_streamIdx] : null;
    final maxMs = _duration.inMilliseconds > 0 ? _duration.inMilliseconds.toDouble() : 1.0;
    final posMs = _position.inMilliseconds.clamp(0, _duration.inMilliseconds > 0 ? _duration.inMilliseconds : 0).toDouble();
    final curSec = _position.inMilliseconds / 1000.0;
    final activeSkip = _skipSegments.where((s) => curSec >= s.startSec && curSec < s.endSec - 1).toList();
    final bufAhead = (_buffer - _position).inSeconds.clamp(0, 999);
    final isTv = TvDeviceScope.of(context).isTv;
    final isPortrait = !isTv && MediaQuery.of(context).orientation == Orientation.portrait;

    final videoSubtitle = curSrc != null
        ? '${curSrc.provider} · ${curSrc.quality}${_usingProxy ? ' · Shield' : ''}${curSrc.latencyMs != null ? ' · ${curSrc.latencyMs}ms' : ''}'
        : 'libmpv 4K HDR';

    final videoLayer = GestureDetector(
      onTap: () => _locked ? _wakeHud() : (_hudVisible ? setState(() => _hudVisible = false) : _wakeHud()),
      onDoubleTapDown: (d) {
        if (_locked) return;
        final w = MediaQuery.of(context).size.width;
        if (d.localPosition.dx < w * 0.4) {
          _queueRelativeSeek(-10);
        } else if (d.localPosition.dx > w * 0.6) {
          _queueRelativeSeek(10);
        }
      },
      child: Stack(
        fit: StackFit.expand,
        children: [
          Video(controller: _controller, fit: _fit, controls: NoVideoControls),
          if (_buffering && _errorMsg == null)
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const CircularProgressIndicator(color: AirBluemTheme.primary),
                  if (_slowSeekHint && _streams.length > 1) ...[
                    const SizedBox(height: 12),
                    _pillAction(Icons.swap_horiz_rounded, 'Slow? Switch Mirror', () {
                      setState(() => _slowSeekHint = false);
                      _triedTargets.clear();
                      _openStream((_streamIdx + 1) % _streams.length, resumeSec: _lastGoodPosSec, isManualSwitch: true);
                    }),
                  ],
                ],
              ),
            ),
          if (_dragMs != null)
            Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.85),
                  borderRadius: BorderRadius.circular(99),
                  border: Border.all(color: AirBluemTheme.primary.withValues(alpha: 0.7)),
                ),
                child: Text(
                  _fmt(Duration(milliseconds: _dragMs!.toInt())),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 17, fontFeatures: [FontFeature.tabularFigures()]),
                ),
              ),
            ),
          if (_osd.isNotEmpty)
            Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.82),
                  borderRadius: BorderRadius.circular(99),
                  border: Border.all(color: AirBluemTheme.borderStrong),
                ),
                child: Text(_osd, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14)),
              ),
            ),
          if (_showStats)
            Positioned(
              top: isPortrait ? 12 : 68,
              right: 16,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: AirBluemTheme.glassCard(radius: 12),
                child: DefaultTextStyle(
                  style: const TextStyle(fontSize: 11.5, color: Colors.white),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Stream Info (libmpv)', style: TextStyle(fontWeight: FontWeight.w800, color: AirBluemTheme.primary)),
                      Text('Quality: ${curSrc?.quality ?? 'Auto'}'),
                      Text('Route: ${_usingProxy ? 'Proxy Shield' : 'Direct CDN'}'),
                      Text('Mirrors: ${_streamIdx + 1}/${_streams.length}'),
                      Text('Buffer: +${bufAhead}s'),
                      Text('Speed: ${_speed}x'),
                      Text('Sub Sync: ${_subDelaySec >= 0 ? '+' : ''}${_subDelaySec.toStringAsFixed(1)}s'),
                      Text('Crisp Mode: ${widget.store.settings.crispEnhancer ? 'ON' : 'OFF'}'),
                    ],
                  ),
                ),
              ),
            ),
          if (activeSkip.isNotEmpty && !_locked)
            Positioned(
              right: 20,
              bottom: isPortrait ? 14 : (_hudVisible ? 108 : 24),
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(backgroundColor: Colors.white, foregroundColor: Colors.black, shape: const StadiumBorder()),
                onPressed: () {
                  HapticFeedback.mediumImpact();
                  _player.seek(Duration(seconds: activeSkip.first.endSec.ceil()));
                },
                icon: const Icon(Icons.skip_next_rounded),
                label: Text('Skip ${activeSkip.first.label}', style: const TextStyle(fontWeight: FontWeight.w800)),
              ),
            ),
          if (_nextEpCountdown > 0 && _findNextEpisode() != null)
            Positioned(
              right: 20,
              bottom: isPortrait ? 14 : 112,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: AirBluemTheme.glassCard(radius: 16, borderColor: AirBluemTheme.primary),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text('UP NEXT IN ${_nextEpCountdown}s', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.primary)),
                        Text('E${_findNextEpisode()!.episode} · ${_findNextEpisode()!.name}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: Colors.white)),
                      ],
                    ),
                    const SizedBox(width: 10),
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: AirBluemTheme.primary, minimumSize: const Size(0, 32), padding: const EdgeInsets.symmetric(horizontal: 12)),
                      onPressed: _playNextEpisode,
                      child: const Text('Play', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: _cancelNextEpisodeCountdown,
                      icon: const Icon(Icons.close_rounded, color: Colors.white70, size: 18),
                    ),
                  ],
                ),
              ),
            ),
          if (_errorMsg != null) _buildErrorCard(),
          if (!isPortrait && _hudVisible)
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Colors.black.withValues(alpha: 0.78), Colors.transparent, Colors.transparent, Colors.black.withValues(alpha: 0.85)],
                ),
              ),
              child: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back_rounded, color: Colors.white)),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(videoSubtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted)),
                                Text(_displayTitle(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Colors.white)),
                              ],
                            ),
                          ),
                        ],
                      ),
                      if (!_locked)
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            IconButton(
                              iconSize: 34,
                              color: Colors.white,
                              onPressed: () => _queueRelativeSeek(-10),
                              icon: const Icon(Icons.replay_10_rounded),
                            ),
                            const SizedBox(width: 28),
                            GestureDetector(
                              onTap: () {
                                HapticFeedback.lightImpact();
                                _player.playOrPause();
                              },
                              child: Container(
                                width: 62,
                                height: 62,
                                decoration: const BoxDecoration(shape: BoxShape.circle, gradient: AirBluemTheme.brandGradient),
                                child: Icon(_playing ? Icons.pause_rounded : Icons.play_arrow_rounded, size: 36, color: Colors.white),
                              ),
                            ),
                            const SizedBox(width: 28),
                            IconButton(
                              iconSize: 34,
                              color: Colors.white,
                              onPressed: () => _queueRelativeSeek(10),
                              icon: const Icon(Icons.forward_10_rounded),
                            ),
                          ],
                        ),
                      if (!_locked) _buildGlassPillControls(context, curSrc, posMs, maxMs),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );

    if (!isPortrait) {
      return Focus(
        focusNode: _focusNode,
        autofocus: true,
        onKeyEvent: _handleKeyEvent,
        child: Scaffold(backgroundColor: Colors.black, body: videoLayer),
      );
    }

    // Portrait Playback Mode: crisp centered 16:9 cinema + minimal top header + glass pill dock + quick controls!
    return Focus(
      focusNode: _focusNode,
      autofocus: true,
      onKeyEvent: _handleKeyEvent,
      child: Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: Column(
          children: [
            // Top bar (matching reference screenshot)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Row(
                children: [
                  IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back_rounded, color: Colors.white)),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(videoSubtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                        Text(_displayTitle(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: Colors.white)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const Spacer(flex: 2),
            AspectRatio(aspectRatio: 16 / 9, child: videoLayer),
            const Spacer(flex: 1),
            if (!_locked)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.center,
                  children: [
                    _pillAction(Icons.high_quality_rounded, '${curSrc?.quality ?? 'Auto'} (${_streams.length})', _showQualitySheet),
                    _pillAction(Icons.subtitles_rounded, 'Audio & Subs', _showAudioSubsSheet),
                    _pillAction(Icons.screen_rotation_rounded, 'Full Landscape', () => _toggleOrientation(context)),
                  ],
                ),
              ),
            const Spacer(flex: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
              child: _locked
                  ? Align(
                      alignment: Alignment.centerRight,
                      child: IconButton(
                        onPressed: () => setState(() => _locked = false),
                        icon: const Icon(Icons.lock_rounded, color: AirBluemTheme.primary),
                      ),
                    )
                  : _buildGlassPillControls(context, curSrc, posMs, maxMs),
            ),
          ],
        ),
      ),
      ),
    );
  }
}

extension _StrExt on String {
  String ifEmpty(String fallback) => trim().isEmpty ? fallback : this;
}
