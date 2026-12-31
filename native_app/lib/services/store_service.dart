import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models.dart';

class StoreService extends ChangeNotifier {
  static const _kSettings = 'airbluem_settings_v5';
  static const _kBookmarks = 'airbluem_bookmarks_v5';
  static const _kHistory = 'airbluem_history_v5';

  AppSettings settings = const AppSettings();
  List<MediaItem> bookmarks = [];
  List<HistoryEntry> history = [];
  bool loaded = false;

  Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final sRaw = prefs.getString(_kSettings);
      if (sRaw != null && sRaw.isNotEmpty) {
        settings = AppSettings.fromJson(jsonDecode(sRaw) as Map<String, dynamic>);
      }
      final bRaw = prefs.getString(_kBookmarks);
      if (bRaw != null && bRaw.isNotEmpty) {
        bookmarks = (jsonDecode(bRaw) as List)
            .whereType<Map<String, dynamic>>()
            .map(MediaItem.fromJson)
            .toList();
      }
      final hRaw = prefs.getString(_kHistory);
      if (hRaw != null && hRaw.isNotEmpty) {
        history = (jsonDecode(hRaw) as List)
            .whereType<Map<String, dynamic>>()
            .map(HistoryEntry.fromJson)
            .toList();
      }
    } catch (_) {
      // ignore corrupted local storage
    }
    loaded = true;
    notifyListeners();
  }

  Future<void> updateSettings(AppSettings next) async {
    settings = next;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kSettings, jsonEncode(next.toJson()));
  }

  bool isBookmarked(String id) => bookmarks.any((b) => b.id == id);

  Future<void> toggleBookmark(MediaItem item) async {
    if (isBookmarked(item.id)) {
      bookmarks.removeWhere((b) => b.id == item.id);
    } else {
      bookmarks.insert(0, item);
    }
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kBookmarks, jsonEncode(bookmarks.map((e) => e.toJson()).toList()));
  }

  Future<void> saveProgress(MediaItem item, int positionSec, int durationSec, {String? episodeKey}) async {
    final targetKey = episodeKey ?? item.id;
    history.removeWhere((h) => (h.episodeKey ?? h.item.id) == targetKey);
    // Keep one top Continue Watching entry per series by replacing older episodes for same show ID
    if (episodeKey != null) {
      history.removeWhere((h) => h.item.id == item.id && h.episodeKey != targetKey);
    }
    history.insert(
      0,
      HistoryEntry(
        item: item,
        positionSec: positionSec,
        durationSec: durationSec,
        updatedAt: DateTime.now().millisecondsSinceEpoch,
        episodeKey: episodeKey,
      ),
    );
    if (history.length > 40) history = history.sublist(0, 40);
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kHistory, jsonEncode(history.map((e) => e.toJson()).toList()));
  }

  Future<void> removeHistoryItem(String id) async {
    history.removeWhere((h) => h.item.id == id);
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kHistory, jsonEncode(history.map((e) => e.toJson()).toList()));
  }

  HistoryEntry? getHistory(String id, {String? episodeKey}) {
    try {
      if (episodeKey != null) {
        return history.firstWhere((h) => h.episodeKey == episodeKey);
      }
      return history.firstWhere((h) => h.item.id == id);
    } catch (_) {
      return null;
    }
  }

  Future<void> clearHistory() async {
    history = [];
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kHistory);
  }
}
