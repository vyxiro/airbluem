import 'package:flutter/material.dart';
import '../models.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../widgets/poster_card.dart';
import 'details_screen.dart';

class LibraryScreen extends StatelessWidget {
  final StoreService store;
  const LibraryScreen({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: store,
      builder: (_, __) => DefaultTabController(
        length: 2,
        child: Scaffold(
          backgroundColor: AirBluemTheme.bg,
          appBar: AppBar(
            title: const Text('Library', style: TextStyle(fontWeight: FontWeight.w900)),
            actions: [
              if (store.history.isNotEmpty)
                TextButton(
                  onPressed: store.clearHistory,
                  child: const Text('Clear History', style: TextStyle(color: AirBluemTheme.primary)),
                ),
            ],
            bottom: const TabBar(
              indicatorColor: AirBluemTheme.primary,
              tabs: [
                Tab(text: 'Watchlist'),
                Tab(text: 'History'),
              ],
            ),
          ),
          body: TabBarView(
            children: [
              _grid(context, store.bookmarks, 'No bookmarked titles yet.'),
              _grid(context, store.history.map((h) => h.item).toList(), 'No watch history yet.'),
            ],
          ),
        ),
      ),
    );
  }

  Widget _grid(BuildContext context, List<MediaItem> items, String emptyMsg) {
    if (items.isEmpty) {
      return Center(child: Text(emptyMsg, style: const TextStyle(color: AirBluemTheme.textMuted)));
    }
    return GridView.builder(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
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
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => DetailsScreen(item: items[i], store: store)),
        ),
      ),
    );
  }
}
