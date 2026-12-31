import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';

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

  int _streamIdx = 0;
  bool _hudVisible = true;
  bool _locked = false;
  bool _buffering = true;
  bool _playing = true;
  Duration _position = Duration.zero;
  Duration _duration = Duration.zero;
  BoxFit _fit = BoxFit.contain;
  double _speed = 1.0;
  double _subDelaySec = 0.0;
  List<RemoteSubtitle> _onlineSubs = [];
  String? _activeOnlineSubUrl;
  String? _errorMsg;
  Timer? _hideTimer;
  Timer? _saveTimer;
  final List<StreamSubscription<dynamic>> _subs = [];

  @override
  void initState() {
    super.initState();
    _streamIdx = widget.initialStreamIdx.clamp(0, widget.streams.isEmpty ? 0 : widget.streams.length - 1);
    WakelockPlus.enable();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
    ]);

    // Real bundled libmpv + FFmpeg 4K HDR/MKV/AC3/DTS engine!
    _player = Player(
      configuration: const PlayerConfiguration(
        bufferSize: 64 * 1024 * 1024, // 64 MB RAM buffer for zero-stutter 4K HDR!
        libass: true,
      ),
    );
    _controller = VideoController(
      _player,
      configuration: const VideoControllerConfiguration(
        enableHardwareAcceleration: true,
      ),
    );

    _subs.add(_player.stream.playing.listen((p) {
      if (mounted) setState(() => _playing = p);
    }));
    _subs.add(_player.stream.buffering.listen((b) {
      if (mounted) setState(() => _buffering = b);
    }));
    _subs.add(_player.stream.position.listen((pos) {
      if (mounted) setState(() => _position = pos);
    }));
    _subs.add(_player.stream.duration.listen((dur) {
      if (mounted) setState(() => _duration = dur);
    }));
    _subs.add(_player.stream.error.listen((err) {
      if (mounted && err.isNotEmpty) setState(() => _errorMsg = err);
    }));

    _openStream(_streamIdx, resumeSec: widget.startSec);
    _loadOnlineSubtitles();
    _scheduleHideHud();
    _saveTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (_duration.inSeconds > 15 && _position.inSeconds > 3) {
        widget.store.saveProgress(widget.item, _position.inSeconds, _duration.inSeconds);
      }
    });
  }

  void _openStream(int idx, {int resumeSec = 0}) {
    if (widget.streams.isEmpty) {
      setState(() => _errorMsg = 'No verified streams available.');
      return;
    }
    final src = widget.streams[idx];
    setState(() {
      _streamIdx = idx;
      _errorMsg = null;
      _buffering = true;
    });
    _player.open(
      Media(
        src.url,
        httpHeaders: src.headers,
        start: resumeSec > 5 ? Duration(seconds: resumeSec) : null,
      ),
    );
  }

  Future<void> _loadOnlineSubtitles() async {
    final list = await AirBluemApi.fetchSubtitles(
      widget.item,
      episode: widget.episode,
      preferredLang: widget.store.settings.preferredSubLang,
    );
    if (mounted) setState(() => _onlineSubs = list);
  }

  void _scheduleHideHud() {
    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(seconds: 4), () {
      if (mounted && _playing && !_locked) setState(() => _hudVisible = false);
    });
  }

  void _wakeHud() {
    setState(() => _hudVisible = true);
    _scheduleHideHud();
  }

  Future<void> _applySubDelay(double nextDelay) async {
    final clamped = (nextDelay * 10).round() / 10.0;
    setState(() => _subDelaySec = clamped);
    try {
      final np = _player.platform as dynamic;
      await np.setProperty('sub-delay', clamped.toStringAsFixed(1));
    } catch (_) {
      // ignore if platform lacks direct property setter
    }
  }

  void _showAudioSubsSheet() {
    final audioTracks = _player.state.tracks.audio;
    final subTracks = _player.state.tracks.subtitle;

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF208080E),
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => DraggableScrollableSheet(
          initialChildSize: 0.72,
          minChildSize: 0.4,
          maxChildSize: 0.92,
          expand: false,
          builder: (_, scrollCtrl) => ListView(
            controller: scrollCtrl,
            padding: const EdgeInsets.all(18),
            children: [
              Center(
                child: Container(
                  width: 42,
                  height: 4,
                  decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(99)),
                ),
              ),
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
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF208080E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.all(18),
        children: [
          const Text('MIRRORS & QUALITY', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted, letterSpacing: 1)),
          const SizedBox(height: 10),
          for (var i = 0; i < widget.streams.length; i++)
            ListTile(
              leading: Icon(
                i == _streamIdx ? Icons.check_circle_rounded : Icons.high_quality_rounded,
                color: i == _streamIdx ? AirBluemTheme.primary : AirBluemTheme.textMuted,
              ),
              title: Text(
                '${widget.streams[i].quality} · ${widget.streams[i].provider}',
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
              ),
              subtitle: Text(
                [
                  if (widget.streams[i].latencyMs != null) '${widget.streams[i].latencyMs}ms',
                  if (widget.streams[i].languages.isNotEmpty) widget.streams[i].languages.join('/'),
                ].join(' · '),
                style: const TextStyle(color: AirBluemTheme.textSubtle, fontSize: 12),
              ),
              onTap: () {
                final cur = _position.inSeconds;
                Navigator.pop(ctx);
                _openStream(i, resumeSec: cur);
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

  @override
  void dispose() {
    if (_duration.inSeconds > 15 && _position.inSeconds > 3) {
      widget.store.saveProgress(widget.item, _position.inSeconds, _duration.inSeconds);
    }
    _hideTimer?.cancel();
    _saveTimer?.cancel();
    for (final s in _subs) {
      s.cancel();
    }
    _player.dispose();
    WakelockPlus.disable();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp, DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final curSrc = widget.streams.isNotEmpty ? widget.streams[_streamIdx] : null;
    final maxMs = _duration.inMilliseconds > 0 ? _duration.inMilliseconds.toDouble() : 1.0;
    final posMs = _position.inMilliseconds.clamp(0, _duration.inMilliseconds > 0 ? _duration.inMilliseconds : 0).toDouble();

    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        onTap: () => _locked ? _wakeHud() : (_hudVisible ? setState(() => _hudVisible = false) : _wakeHud()),
        child: Stack(
          fit: StackFit.expand,
          children: [
            Video(controller: _controller, fit: _fit, controls: NoVideoControls),
            if (_buffering && _errorMsg == null)
              const Center(child: CircularProgressIndicator(color: AirBluemTheme.primary)),
            if (_errorMsg != null)
              Center(
                child: Container(
                  padding: const EdgeInsets.all(20),
                  margin: const EdgeInsets.all(24),
                  decoration: AirBluemTheme.glassCard(radius: 18, borderColor: AirBluemTheme.danger),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('Playback Error', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Colors.white)),
                      const SizedBox(height: 6),
                      Text(_errorMsg!, maxLines: 3, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted)),
                      const SizedBox(height: 14),
                      if (_streamIdx + 1 < widget.streams.length)
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(backgroundColor: AirBluemTheme.primary),
                          onPressed: () => _openStream(_streamIdx + 1, resumeSec: _position.inSeconds),
                          child: const Text('Try Next Real Mirror', style: TextStyle(color: Colors.white)),
                        ),
                    ],
                  ),
                ),
              ),
            if (_hudVisible)
              Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.black.withOpacity(0.76),
                      Colors.transparent,
                      Colors.transparent,
                      Colors.black.withOpacity(0.84),
                    ],
                  ),
                ),
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            IconButton(
                              onPressed: () => Navigator.pop(context),
                              icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
                            ),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(widget.item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Colors.white)),
                                  Text(
                                    'libmpv 4K HDR · ${curSrc?.quality ?? 'Auto'}${curSrc?.latencyMs != null ? ' · ${curSrc!.latencyMs}ms' : ''}',
                                    style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              onPressed: () => setState(() => _locked = !_locked),
                              icon: Icon(_locked ? Icons.lock_rounded : Icons.lock_open_rounded, color: Colors.white),
                            ),
                          ],
                        ),
                        if (!_locked)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              IconButton(
                                iconSize: 36,
                                color: Colors.white,
                                onPressed: () => _player.seek(_position - const Duration(seconds: 10)),
                                icon: const Icon(Icons.replay_10_rounded),
                              ),
                              const SizedBox(width: 28),
                              GestureDetector(
                                onTap: () => _player.playOrPause(),
                                child: Container(
                                  width: 64,
                                  height: 64,
                                  decoration: const BoxDecoration(shape: BoxShape.circle, gradient: AirBluemTheme.brandGradient),
                                  child: Icon(_playing ? Icons.pause_rounded : Icons.play_arrow_rounded, size: 38, color: Colors.white),
                                ),
                              ),
                              const SizedBox(width: 28),
                              IconButton(
                                iconSize: 36,
                                color: Colors.white,
                                onPressed: () => _player.seek(_position + const Duration(seconds: 10)),
                                icon: const Icon(Icons.forward_10_rounded),
                              ),
                            ],
                          ),
                        if (!_locked)
                          Column(
                            children: [
                              Row(
                                children: [
                                  Text(_fmt(_position), style: const TextStyle(fontSize: 12, color: Colors.white, fontWeight: FontWeight.w600)),
                                  Expanded(
                                    child: Slider(
                                      value: posMs,
                                      max: maxMs,
                                      activeColor: AirBluemTheme.primary,
                                      inactiveColor: Colors.white24,
                                      onChanged: (v) => _player.seek(Duration(milliseconds: v.toInt())),
                                    ),
                                  ),
                                  Text(_fmt(_duration), style: const TextStyle(fontSize: 12, color: Colors.white, fontWeight: FontWeight.w600)),
                                ],
                              ),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                                children: [
                                  TextButton.icon(
                                    onPressed: _showAudioSubsSheet,
                                    icon: const Icon(Icons.subtitles_rounded, size: 18, color: Colors.white),
                                    label: const Text('Audio & Subs', style: TextStyle(color: Colors.white, fontSize: 12)),
                                  ),
                                  TextButton.icon(
                                    onPressed: _showQualitySheet,
                                    icon: const Icon(Icons.high_quality_rounded, size: 18, color: Colors.white),
                                    label: Text(curSrc?.quality ?? 'Quality', style: const TextStyle(color: Colors.white, fontSize: 12)),
                                  ),
                                  TextButton.icon(
                                    onPressed: () {
                                      const fits = [BoxFit.contain, BoxFit.cover, BoxFit.fill];
                                      setState(() => _fit = fits[(fits.indexOf(_fit) + 1) % fits.length]);
                                    },
                                    icon: const Icon(Icons.aspect_ratio_rounded, size: 18, color: Colors.white),
                                    label: Text(_fit.name.toUpperCase(), style: const TextStyle(color: Colors.white, fontSize: 12)),
                                  ),
                                  TextButton(
                                    onPressed: () {
                                      const speeds = [0.75, 1.0, 1.25, 1.5, 2.0];
                                      final next = speeds[(speeds.indexOf(_speed) + 1) % speeds.length];
                                      setState(() => _speed = next);
                                      _player.setRate(next);
                                    },
                                    child: Text('${_speed}x', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

extension _StrExt on String {
  String ifEmpty(String fallback) => trim().isEmpty ? fallback : this;
}
