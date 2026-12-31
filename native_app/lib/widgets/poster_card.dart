import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../models.dart';
import '../theme.dart';
import '../tv/app_focus.dart';

class ResilientPoster extends StatefulWidget {
  final MediaItem item;
  final BoxFit fit;
  const ResilientPoster({super.key, required this.item, this.fit = BoxFit.cover});

  @override
  State<ResilientPoster> createState() => _ResilientPosterState();
}

class _ResilientPosterState extends State<ResilientPoster> {
  int _idx = 0;

  @override
  void didUpdateWidget(covariant ResilientPoster oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.item.id != widget.item.id) _idx = 0;
  }

  @override
  Widget build(BuildContext context) {
    final cands = widget.item.posterCandidates;
    if (cands.isEmpty || _idx >= cands.length) {
      return Container(
        decoration: const BoxDecoration(gradient: AirBluemTheme.cardGradient),
        alignment: Alignment.center,
        padding: const EdgeInsets.all(10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.movie_rounded, color: AirBluemTheme.textMuted, size: 26),
            const SizedBox(height: 6),
            Text(
              widget.item.title,
              maxLines: 3,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AirBluemTheme.textMuted),
            ),
          ],
        ),
      );
    }

    return CachedNetworkImage(
      imageUrl: cands[_idx],
      fit: widget.fit,
      memCacheWidth: 360,
      fadeInDuration: const Duration(milliseconds: 180),
      placeholder: (_, __) => Container(color: AirBluemTheme.surface),
      errorWidget: (_, __, ___) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && _idx < cands.length) setState(() => _idx++);
        });
        return Container(color: AirBluemTheme.surface);
      },
    );
  }
}

class PosterCard extends StatelessWidget {
  final MediaItem item;
  final VoidCallback onTap;
  final double width;
  final VoidCallback? onQuickPlay;
  final bool showTitle;

  const PosterCard({
    super.key,
    required this.item,
    required this.onTap,
    this.width = 128,
    this.onQuickPlay,
    this.showTitle = true,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      child: AirBluemFocusable(
        borderRadius: BorderRadius.circular(13),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 2 / 3,
              child: Container(
                decoration: AirBluemTheme.glassCard(radius: 13),
                clipBehavior: Clip.antiAlias,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ResilientPoster(item: item),
                    if (item.score != null && item.score! > 0)
                      Positioned(
                        left: 6,
                        top: 6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.78),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: AirBluemTheme.amber.withValues(alpha: 0.55)),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.star_rounded, size: 11, color: AirBluemTheme.amber),
                              const SizedBox(width: 2),
                              Text(
                                item.score!.toStringAsFixed(1),
                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white),
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (onQuickPlay != null)
                      Positioned(
                        right: 6,
                        bottom: 6,
                        child: GestureDetector(
                          onTap: onQuickPlay,
                          child: Container(
                            width: 30,
                            height: 30,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              gradient: AirBluemTheme.brandGradient,
                            ),
                            child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 18),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            if (showTitle) ...[
              const SizedBox(height: 6),
              Text(
                item.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AirBluemTheme.textMuted),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class ContinueWatchingCard extends StatelessWidget {
  final HistoryEntry entry;
  final VoidCallback onTap;
  final VoidCallback onRemove;

  const ContinueWatchingCard({
    super.key,
    required this.entry,
    required this.onTap,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    final pct = entry.durationSec > 0 ? (entry.positionSec / entry.durationSec).clamp(0.04, 1.0) : 0.1;
    final minsLeft = entry.durationSec > entry.positionSec ? ((entry.durationSec - entry.positionSec) ~/ 60) : 0;

    return AirBluemFocusable(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        width: 264,
        height: 98,
        decoration: AirBluemTheme.glassCard(radius: 14),
        clipBehavior: Clip.antiAlias,
        child: Row(
          children: [
            SizedBox(
              width: 72,
              height: double.infinity,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ResilientPoster(item: entry.item),
                  Container(color: Colors.black.withValues(alpha: 0.3)),
                  const Center(
                    child: CircleAvatar(
                      radius: 14,
                      backgroundColor: AirBluemTheme.primary,
                      child: Icon(Icons.play_arrow_rounded, color: Colors.white, size: 18),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            entry.item.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: Colors.white),
                          ),
                        ),
                        InkWell(
                          onTap: onRemove,
                          child: const Padding(
                            padding: EdgeInsets.all(2),
                            child: Icon(Icons.close_rounded, size: 16, color: AirBluemTheme.textSubtle),
                          ),
                        ),
                      ],
                    ),
                    Text(
                      minsLeft > 0 ? '$minsLeft min left' : 'Resume',
                      style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted),
                    ),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: pct,
                        minHeight: 4,
                        backgroundColor: Colors.white12,
                        valueColor: const AlwaysStoppedAnimation(AirBluemTheme.primary),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class TopTenShelf extends StatelessWidget {
  final String title;
  final List<MediaItem> items;
  final ValueChanged<MediaItem> onSelect;

  const TopTenShelf({super.key, required this.title, required this.items, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    final top = items.take(10).toList();
    if (top.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              Text(title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: Colors.white)),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: AirBluemTheme.primary, borderRadius: BorderRadius.circular(6)),
                child: const Text('HOT', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Colors.white)),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 194,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: top.length,
            separatorBuilder: (_, __) => const SizedBox(width: 14),
            itemBuilder: (context, idx) {
              final item = top[idx];
              return AirBluemFocusable(
                borderRadius: BorderRadius.circular(13),
                onTap: () => onSelect(item),
                child: SizedBox(
                  width: 168,
                  child: Stack(
                    alignment: Alignment.bottomLeft,
                    children: [
                      Positioned(
                        left: 0,
                        bottom: -14,
                        child: Stack(
                          children: [
                            Text(
                              '${idx + 1}',
                              style: TextStyle(
                                fontSize: 118,
                                fontWeight: FontWeight.w900,
                                height: 0.9,
                                foreground: Paint()
                                  ..style = PaintingStyle.stroke
                                  ..strokeWidth = 3.5
                                  ..color = Colors.white.withValues(alpha: 0.78),
                              ),
                            ),
                            Text(
                              '${idx + 1}',
                              style: const TextStyle(fontSize: 118, fontWeight: FontWeight.w900, height: 0.9, color: Colors.black),
                            ),
                          ],
                        ),
                      ),
                      Positioned(
                        right: 0,
                        top: 2,
                        bottom: 4,
                        width: 122,
                        child: Container(
                          decoration: AirBluemTheme.glassCard(radius: 13, borderColor: AirBluemTheme.borderStrong),
                          clipBehavior: Clip.antiAlias,
                          child: ResilientPoster(item: item),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 22),
      ],
    );
  }
}

class MediaShelf extends StatelessWidget {
  final String title;
  final String? badge;
  final List<MediaItem> items;
  final ValueChanged<MediaItem> onSelect;
  final ValueChanged<MediaItem>? onQuickPlay;
  final VoidCallback? onViewAll;
  final bool showTitle;

  const MediaShelf({
    super.key,
    required this.title,
    this.badge,
    required this.items,
    required this.onSelect,
    this.onQuickPlay,
    this.onViewAll,
    this.showTitle = true,
  });

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              Flexible(
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white),
                ),
              ),
              if (badge != null && badge!.isNotEmpty) ...[
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(
                    color: AirBluemTheme.surface2,
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: AirBluemTheme.borderStrong),
                  ),
                  child: Text(badge!, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted)),
                ),
              ],
              const Spacer(),
              if (onViewAll != null)
                TextButton(
                  style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), minimumSize: Size.zero),
                  onPressed: onViewAll,
                  child: const Text('View All', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AirBluemTheme.primary)),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: showTitle ? 222 : 196,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (_, i) => PosterCard(
              item: items[i],
              showTitle: showTitle,
              onTap: () => onSelect(items[i]),
              onQuickPlay: onQuickPlay != null ? () => onQuickPlay!(items[i]) : null,
            ),
          ),
        ),
        const SizedBox(height: 20),
      ],
    );
  }
}

void showViewAllGridModal(
  BuildContext context, {
  required String title,
  required List<MediaItem> items,
  required ValueChanged<MediaItem> onSelect,
}) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AirBluemTheme.bg,
    builder: (ctx) => SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
            child: Row(
              children: [
                Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white))),
                IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close_rounded, color: Colors.white)),
              ],
            ),
          ),
          Expanded(
            child: GridView.builder(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
              physics: const BouncingScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 150,
                childAspectRatio: 0.56,
                crossAxisSpacing: 12,
                mainAxisSpacing: 14,
              ),
              itemCount: items.length,
              itemBuilder: (_, i) => PosterCard(
                item: items[i],
                onTap: () {
                  Navigator.pop(ctx);
                  onSelect(items[i]);
                },
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
