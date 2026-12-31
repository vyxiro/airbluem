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
import 'widgets/airbluem_branding.dart';
import 'theme.dart';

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
  runApp(AirBluemApp(store: store));
}

class AirBluemApp extends StatelessWidget {
  final StoreService store;
  const AirBluemApp({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'AirBluem',
      debugShowCheckedModeBanner: false,
      theme: AirBluemTheme.darkTheme(),
      home: _SplashGate(store: store),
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
    _timer = Timer(const Duration(milliseconds: 1900), () {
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
                            BoxShadow(color: AirBluemTheme.primary.withValues(alpha: 0.42), blurRadius: 38, spreadRadius: 2),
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
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: AirBluemTheme.borderStrong),
                    shape: const StadiumBorder(),
                  ),
                  onPressed: () {
                    _timer?.cancel();
                    setState(() => _showSplash = false);
                  },
                  child: const Text('Skip'),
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

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.of(context).size.width >= 760;
    final pages = [
      HomeScreen(store: widget.store, onOpenSearch: () => setState(() => _tab = 1)),
      SearchScreen(store: widget.store),
      ExploreScreen(store: widget.store),
      LibraryScreen(store: widget.store),
      SettingsScreen(store: widget.store),
    ];

    const navItems = [
      (Icons.home_rounded, 'Home'),
      (Icons.search_rounded, 'Search'),
      (Icons.explore_rounded, 'Discover'),
      (Icons.video_library_rounded, 'Library'),
      (Icons.settings_rounded, 'Settings'),
    ];

    if (isWide) {
      return Scaffold(
        backgroundColor: AirBluemTheme.bg,
        body: Row(
          children: [
            Container(
              width: 82,
              decoration: const BoxDecoration(
                color: Color(0xD907070C),
                border: Border(right: BorderSide(color: AirBluemTheme.border)),
              ),
              child: SafeArea(
                child: Column(
                  children: [
                    const SizedBox(height: 18),
                    const AirBluemPrismIcon(size: 42),
                    const Spacer(),
                    for (var i = 0; i < navItems.length; i++)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(16),
                          onTap: () => setState(() => _tab = i),
                          child: Container(
                            width: 66,
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(16),
                              gradient: _tab == i ? AirBluemTheme.brandGradient : null,
                            ),
                            child: Column(
                              children: [
                                Icon(navItems[i].$1, size: 22, color: _tab == i ? Colors.white : AirBluemTheme.textMuted),
                                const SizedBox(height: 3),
                                Text(
                                  navItems[i].$2,
                                  style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: _tab == i ? Colors.white : AirBluemTheme.textMuted),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    const Spacer(),
                  ],
                ),
              ),
            ),
            Expanded(child: IndexedStack(index: _tab, children: pages)),
          ],
        ),
      );
    }

    return Scaffold(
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
              child: Container(
                height: 60,
                padding: const EdgeInsets.symmetric(horizontal: 6),
                decoration: BoxDecoration(
                  color: const Color(0xE008080E),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AirBluemTheme.borderStrong),
                  boxShadow: [
                    BoxShadow(color: Colors.black.withValues(alpha: 0.78), blurRadius: 24, offset: const Offset(0, 10)),
                  ],
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    for (var i = 0; i < navItems.length; i++)
                      Expanded(
                        child: GestureDetector(
                          onTap: () => setState(() => _tab = i),
                          child: Container(
                            padding: const EdgeInsets.symmetric(vertical: 7),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(999),
                              gradient: _tab == i ? AirBluemTheme.brandGradient : null,
                            ),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(navItems[i].$1, size: 19, color: _tab == i ? Colors.white : AirBluemTheme.textMuted),
                                Text(
                                  navItems[i].$2,
                                  style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: _tab == i ? Colors.white : AirBluemTheme.textMuted),
                                ),
                              ],
                            ),
                          ),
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
