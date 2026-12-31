import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:media_kit/media_kit.dart';
import 'services/api_service.dart';
import 'services/store_service.dart';
import 'screens/home_screen.dart';
import 'screens/search_screen.dart';
import 'screens/explore_screen.dart';
import 'screens/library_screen.dart';
import 'screens/settings_screen.dart';
import 'tv/app_focus.dart';
import 'tv/tv_device.dart';
import 'widgets/airbluem_branding.dart';
import 'theme.dart';

/// Global notifier so TvLogicalScale steps aside while NativePlayerScreen is on top,
/// keeping 4K hardware video surfaces pixel-perfect 1:1 on Android TV.
final ValueNotifier<bool> airbluemPlayerRouteOpen = ValueNotifier<bool>(false);

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  MediaKit.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: AirBluemTheme.bg,
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  final store = StoreService();
  await store.init();
  final tvInfo = await TvDeviceInfo.detect();
  runApp(AirBluemApp(store: store, tvInfo: tvInfo));
}

class AirBluemApp extends StatelessWidget {
  final StoreService store;
  final TvDeviceInfo tvInfo;
  const AirBluemApp({super.key, required this.store, this.tvInfo = const TvDeviceInfo()});

  @override
  Widget build(BuildContext context) {
    return TvDeviceScope(
      info: tvInfo,
      child: FocusVisibilityScope(
        television: tvInfo.isTv,
        child: MaterialApp(
          title: 'AirBluem',
          debugShowCheckedModeBanner: false,
          theme: AirBluemTheme.darkTheme(),
          builder: (ctx, child) {
            return ValueListenableBuilder<bool>(
              valueListenable: airbluemPlayerRouteOpen,
              builder: (_, isPlayerOpen, c) => TvLogicalScale(
                enabled: tvInfo.isTv,
                bypass: isPlayerOpen,
                child: c ?? const SizedBox.shrink(),
              ),
              child: child,
            );
          },
          home: _SplashGate(store: store),
        ),
      ),
    );
  }
}

class _SplashGate extends StatefulWidget {
  final StoreService store;
  const _SplashGate({required this.store});

  @override
  State<_SplashGate> createState() => _SplashGateState();
}

class _SplashGateState extends State<_SplashGate> with SingleTickerProviderStateMixin {
  bool _showSplash = true;
  late final AnimationController _ctrl;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..forward();
    // Wake Render backend silently while the Sakura splash animation plays!
    AirBluemApi.wakeBackend(widget.store.settings.serverUrl);
    _timer = Timer(const Duration(milliseconds: 1700), () {
      if (mounted) setState(() => _showSplash = false);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_showSplash) {
      return Scaffold(
        backgroundColor: AirBluemTheme.bg,
        body: Stack(
          fit: StackFit.expand,
          children: [
            Container(
              decoration: const BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment(0, -0.15),
                  radius: 0.9,
                  colors: [Color(0xFF1A0B22), Color(0xFF000000)],
                ),
              ),
            ),
            const SakuraPetalRain(count: 22, opacity: 0.9),
            Center(
              child: FadeTransition(
                opacity: CurvedAnimation(parent: _ctrl, curve: Curves.easeOutCubic),
                child: ScaleTransition(
                  scale: Tween(begin: 0.9, end: 1.0).animate(CurvedAnimation(parent: _ctrl, curve: Curves.easeOutCubic)),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: [
                            BoxShadow(color: AirBluemTheme.primary.withValues(alpha: 0.45), blurRadius: 42, spreadRadius: 2),
                          ],
                        ),
                        child: const AirBluemPrismIcon(size: 88),
                      ),
                      const SizedBox(height: 18),
                      RichText(
                        text: const TextSpan(
                          style: TextStyle(fontSize: 36, fontWeight: FontWeight.w900, letterSpacing: -0.8),
                          children: [
                            TextSpan(text: 'Air', style: TextStyle(color: Colors.white)),
                            TextSpan(text: 'Bluem', style: TextStyle(color: AirBluemTheme.primary)),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'CINEMA BEYOND · NATIVE 4K HDR',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 2.2, color: AirBluemTheme.textSubtle),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Positioned(
              right: 20,
              bottom: 28,
              child: SafeArea(
                child: AirBluemFocusable(
                  borderRadius: BorderRadius.circular(999),
                  sakuraGlow: true,
                  onTap: () {
                    _timer?.cancel();
                    setState(() => _showSplash = false);
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(999),
                      color: Colors.black.withValues(alpha: 0.55),
                      border: Border.all(color: AirBluemTheme.borderStrong),
                    ),
                    child: const Text('Skip', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    }
    return MainShell(store: widget.store);
  }
}

class MainShell extends StatefulWidget {
  final StoreService store;
  const MainShell({super.key, required this.store});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _tab = 0;
  late final List<FocusNode> _sidebarNodes = List.generate(5, (i) => FocusNode(debugLabel: 'ab_sidebar_$i'));
  int? _focusedSidebarIdx;
  bool _cursorHidden = false;
  Timer? _cursorTimer;
  Offset? _lastPointerPos;

  static const _navItems = [
    (Icons.home_outlined, Icons.home_rounded, 'Home'),
    (Icons.search_rounded, Icons.search_rounded, 'Search'),
    (Icons.explore_outlined, Icons.explore_rounded, 'Discover'),
    (Icons.video_library_outlined, Icons.video_library_rounded, 'Library'),
    (Icons.settings_outlined, Icons.settings_rounded, 'Settings'),
  ];

  @override
  void initState() {
    super.initState();
    for (var i = 0; i < _sidebarNodes.length; i++) {
      _sidebarNodes[i].addListener(_syncSidebarFocus);
    }
  }

  void _syncSidebarFocus() {
    if (!mounted) return;
    int? hit;
    for (var i = 0; i < _sidebarNodes.length; i++) {
      if (_sidebarNodes[i].hasFocus) {
        hit = i;
        break;
      }
    }
    if (hit != _focusedSidebarIdx) {
      setState(() => _focusedSidebarIdx = hit);
    }
  }

  void _wakeCursor(bool isTv) {
    if (!isTv) return;
    if (_cursorHidden) setState(() => _cursorHidden = false);
    _cursorTimer?.cancel();
    _cursorTimer = Timer(const Duration(seconds: 3), () {
      if (mounted && !_cursorHidden) setState(() => _cursorHidden = true);
    });
  }

  @override
  void dispose() {
    _cursorTimer?.cancel();
    for (final n in _sidebarNodes) {
      n.removeListener(_syncSidebarFocus);
      n.dispose();
    }
    super.dispose();
  }

  /// Cross-scope D-pad LEFT handler: when no focusable neighbour exists to the left
  /// in the content row, jump cleanly to the active sidebar icon (matching SkyStream!).
  KeyEventResult _handleContentKey(FocusNode _, KeyEvent event) {
    if (event is! KeyDownEvent && event is! KeyRepeatEvent) return KeyEventResult.ignored;
    if (event.logicalKey != LogicalKeyboardKey.arrowLeft) return KeyEventResult.ignored;
    final primary = FocusManager.instance.primaryFocus;
    if (primary == null || primary is FocusScopeNode) return KeyEventResult.ignored;
    final scope = primary.nearestScope;
    if (scope == null) return KeyEventResult.ignored;

    final rect = primary.rect;
    final hasLeftNeighbor = scope.traversalDescendants.any((other) {
      if (other == primary || other.rect == rect) return false;
      final inSameRow = other.rect.top < rect.bottom && other.rect.bottom > rect.top;
      return inSameRow && other.rect.center.dx <= rect.left;
    });
    if (hasLeftNeighbor) return KeyEventResult.ignored;

    final target = _sidebarNodes[_tab.clamp(0, _sidebarNodes.length - 1)];
    if (target.canRequestFocus) {
      target.requestFocus();
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  Widget build(BuildContext context) {
    final tv = TvDeviceScope.of(context);
    final isWide = tv.isTv || MediaQuery.of(context).size.width >= 760;

    final pages = [
      HomeScreen(store: widget.store, onOpenSearch: () => setState(() => _tab = 1)),
      SearchScreen(store: widget.store),
      ExploreScreen(store: widget.store),
      LibraryScreen(store: widget.store),
      SettingsScreen(store: widget.store),
    ];

    final content = PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_tab != 0) {
          setState(() => _tab = 0);
        } else {
          SystemNavigator.pop();
        }
      },
      child: isWide
          ? Listener(
              behavior: HitTestBehavior.translucent,
              onPointerDown: (e) {
                _lastPointerPos = e.position;
                _wakeCursor(tv.isTv);
              },
              onPointerHover: (e) {
                if (e.position != _lastPointerPos) {
                  _lastPointerPos = e.position;
                  _wakeCursor(tv.isTv);
                }
              },
              child: MouseRegion(
                opaque: false,
                cursor: tv.isTv && _cursorHidden ? SystemMouseCursors.none : MouseCursor.defer,
                child: Scaffold(
                  backgroundColor: AirBluemTheme.bg,
                  body: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      // Main content area in its own FocusTraversalGroup
                      Positioned.fill(
                        left: 86,
                        child: FocusTraversalGroup(
                          policy: RowTraversalPolicy(),
                          child: Focus(
                            canRequestFocus: false,
                            skipTraversal: true,
                            onKeyEvent: _handleContentKey,
                            child: IndexedStack(index: _tab, children: pages),
                          ),
                        ),
                      ),
                      // Floating Sakura Glass Sidebar Dock (top layer so focus tooltip floats cleanly over artwork!)
                      Positioned(
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: 86,
                        child: FocusTraversalGroup(
                          policy: WidgetOrderTraversalPolicy(),
                          child: _TvSidebarDock(
                            tab: _tab,
                            focusedIdx: _focusedSidebarIdx,
                            focusNodes: _sidebarNodes,
                            onSelect: (i) {
                              HapticFeedback.selectionClick();
                              setState(() => _tab = i);
                            },
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            )
          : Scaffold(
              backgroundColor: AirBluemTheme.bg,
              body: Stack(
                children: [
                  IndexedStack(index: _tab, children: pages),
                  Positioned(
                    left: 12,
                    right: 12,
                    bottom: 12,
                    child: SafeArea(
                      top: false,
                      child: _MobileGlassPillNav(
                        tab: _tab,
                        navItems: _navItems,
                        onSelect: (i) {
                          HapticFeedback.selectionClick();
                          setState(() => _tab = i);
                        },
                      ),
                    ),
                  ),
                ],
              ),
            ),
    );
    return content;
  }
}

class _TvSidebarDock extends StatelessWidget {
  final int tab;
  final int? focusedIdx;
  final List<FocusNode> focusNodes;
  final ValueChanged<int> onSelect;

  const _TvSidebarDock({
    required this.tab,
    required this.focusedIdx,
    required this.focusNodes,
    required this.onSelect,
  });

  static const _items = _MainShellState._navItems;

  @override
  Widget build(BuildContext context) {
    final showFocusVis = FocusVisibility.of(context);
    return SafeArea(
      child: Center(
        child: Container(
          width: 66,
          padding: const EdgeInsets.symmetric(vertical: 14),
          decoration: BoxDecoration(
            color: const Color(0xEC090910),
            borderRadius: BorderRadius.circular(32),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
            boxShadow: const [
              BoxShadow(color: Color(0xAA000000), blurRadius: 28, offset: Offset(0, 10)),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const AirBluemPrismIcon(size: 36),
              const SizedBox(height: 16),
              for (var i = 0; i < _items.length; i++) ...[
                _SidebarNavIcon(
                  index: i,
                  icon: tab == i ? _items[i].$2 : _items[i].$1,
                  label: _items[i].$3,
                  selected: tab == i,
                  focused: focusedIdx == i && showFocusVis,
                  focusNode: focusNodes[i],
                  allNodes: focusNodes,
                  onTap: () => onSelect(i),
                ),
                if (i < _items.length - 1) const SizedBox(height: 10),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SidebarNavIcon extends StatelessWidget {
  final int index;
  final IconData icon;
  final String label;
  final bool selected;
  final bool focused;
  final FocusNode focusNode;
  final List<FocusNode> allNodes;
  final VoidCallback onTap;

  const _SidebarNavIcon({
    required this.index,
    required this.icon,
    required this.label,
    required this.selected,
    required this.focused,
    required this.focusNode,
    required this.allNodes,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final size = focused ? 50.0 : 42.0;
    return Focus(
      focusNode: focusNode,
      onKeyEvent: (_, event) {
        if (event is KeyDownEvent || event is KeyRepeatEvent) {
          final k = event.logicalKey;
          if (k == LogicalKeyboardKey.arrowDown && index < allNodes.length - 1) {
            allNodes[index + 1].requestFocus();
            return KeyEventResult.handled;
          }
          if (k == LogicalKeyboardKey.arrowUp && index > 0) {
            allNodes[index - 1].requestFocus();
            return KeyEventResult.handled;
          }
          if (k == LogicalKeyboardKey.select || k == LogicalKeyboardKey.enter || k == LogicalKeyboardKey.space) {
            if (event is KeyDownEvent) onTap();
            return KeyEventResult.handled;
          }
        }
        return KeyEventResult.ignored;
      },
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          GestureDetector(
            onTap: () {
              focusNode.requestFocus();
              onTap();
            },
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 160),
              curve: Curves.easeOutCubic,
              width: size,
              height: size,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: selected ? AirBluemTheme.brandGradient : null,
                color: selected ? null : (focused ? const Color(0xFF282032) : const Color(0xFF1A1A22)),
                border: focused
                    ? Border.all(color: Colors.white, width: 2.0, strokeAlign: BorderSide.strokeAlignOutside)
                    : Border.all(color: selected ? AirBluemTheme.primary.withValues(alpha: 0.5) : Colors.transparent),
                boxShadow: AirBluemFocus.sakuraGlow(focused: focused, active: selected),
              ),
              child: Icon(
                icon,
                color: selected || focused ? Colors.white : AirBluemTheme.textMuted,
                size: focused ? 24 : 20,
              ),
            ),
          ),
          // Floating glass tooltip pill shows exactly which nav icon the TV remote is on!
          if (focused)
            Positioned(
              left: 62,
              child: IgnorePointer(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: const Color(0xF015121E),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AirBluemTheme.primary.withValues(alpha: 0.55)),
                    boxShadow: [
                      BoxShadow(color: AirBluemTheme.primary.withValues(alpha: 0.35), blurRadius: 14),
                      const BoxShadow(color: Color(0xAA000000), blurRadius: 10, offset: Offset(0, 4)),
                    ],
                  ),
                  child: Text(
                    label,
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: 0.2),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _MobileGlassPillNav extends StatelessWidget {
  final int tab;
  final List<(IconData, IconData, String)> navItems;
  final ValueChanged<int> onSelect;

  const _MobileGlassPillNav({
    required this.tab,
    required this.navItems,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 62,
      padding: const EdgeInsets.symmetric(horizontal: 6),
      decoration: BoxDecoration(
        color: const Color(0xEA08080E),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
        boxShadow: const [
          BoxShadow(color: Color(0xCC000000), blurRadius: 26, offset: Offset(0, 10)),
        ],
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceAround,
        children: [
          for (var i = 0; i < navItems.length; i++)
            Expanded(
              child: AirBluemFocusable(
                borderRadius: BorderRadius.circular(999),
                sakuraGlow: true,
                onTap: () => onSelect(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  curve: Curves.easeOutCubic,
                  padding: const EdgeInsets.symmetric(vertical: 7),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(999),
                    gradient: tab == i ? AirBluemTheme.brandGradient : null,
                    boxShadow: AirBluemFocus.sakuraGlow(focused: false, active: tab == i),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        tab == i ? navItems[i].$2 : navItems[i].$1,
                        size: tab == i ? 20 : 19,
                        color: tab == i ? Colors.white : AirBluemTheme.textMuted,
                      ),
                      Text(
                        navItems[i].$3,
                        style: TextStyle(
                          fontSize: 9.5,
                          fontWeight: tab == i ? FontWeight.w800 : FontWeight.w600,
                          color: tab == i ? Colors.white : AirBluemTheme.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
