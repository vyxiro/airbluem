import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme.dart';

/// Unified `:focus-visible` rule inspired by SkyStream's AppFocus:
/// - On Android TV, focus indicators show from Frame 1.
/// - On Mobile/iOS/Desktop, rings stay hidden until a D-pad/keyboard steering key is pressed,
///   and hide immediately on any pointer tap (zero stuck white boxes after thumb taps!).
/// - Forces `alwaysTraditional` when steering so Android network remotes with `deviceId == -1`
///   still render crisp focus highlights everywhere.
class FocusVisibilityScope extends StatefulWidget {
  final bool television;
  final Widget child;

  const FocusVisibilityScope({
    super.key,
    this.television = false,
    required this.child,
  });

  @override
  State<FocusVisibilityScope> createState() => _FocusVisibilityScopeState();
}

class _FocusVisibilityScopeState extends State<FocusVisibilityScope> {
  late final ValueNotifier<bool> _visible = ValueNotifier<bool>(widget.television);

  static final Set<LogicalKeyboardKey> _steeringKeys = <LogicalKeyboardKey>{
    LogicalKeyboardKey.arrowUp,
    LogicalKeyboardKey.arrowDown,
    LogicalKeyboardKey.arrowLeft,
    LogicalKeyboardKey.arrowRight,
    LogicalKeyboardKey.tab,
    LogicalKeyboardKey.select,
    LogicalKeyboardKey.enter,
    LogicalKeyboardKey.numpadEnter,
    LogicalKeyboardKey.space,
    LogicalKeyboardKey.pageUp,
    LogicalKeyboardKey.pageDown,
    LogicalKeyboardKey.gameButtonA,
    LogicalKeyboardKey.gameButtonSelect,
    LogicalKeyboardKey.gameButtonStart,
  };

  @override
  void initState() {
    super.initState();
    FocusVisibility._active = _visible;
    _applyStrategy();
    GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
    HardwareKeyboard.instance.addHandler(_onKey);
  }

  @override
  void didUpdateWidget(covariant FocusVisibilityScope oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.television && !oldWidget.television) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _set(true);
      });
    }
  }

  @override
  void dispose() {
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
    HardwareKeyboard.instance.removeHandler(_onKey);
    FocusManager.instance.highlightStrategy = FocusHighlightStrategy.automatic;
    if (identical(FocusVisibility._active, _visible)) FocusVisibility._active = null;
    _visible.dispose();
    super.dispose();
  }

  void _onPointer(PointerEvent event) {
    if (event is PointerDownEvent) _set(false);
  }

  bool _onKey(KeyEvent event) {
    if (event is KeyDownEvent) {
      final kb = HardwareKeyboard.instance;
      if (!kb.isControlPressed && !kb.isAltPressed && !kb.isMetaPressed && _steeringKeys.contains(event.logicalKey)) {
        _set(true);
      }
    }
    return false;
  }

  void _set(bool v) {
    if (_visible.value == v) return;
    _visible.value = v;
    _applyStrategy();
  }

  void _applyStrategy() {
    FocusManager.instance.highlightStrategy =
        _visible.value ? FocusHighlightStrategy.alwaysTraditional : FocusHighlightStrategy.alwaysTouch;
  }

  @override
  Widget build(BuildContext context) {
    return FocusVisibility._(notifier: _visible, child: widget.child);
  }
}

class FocusVisibility extends InheritedNotifier<ValueNotifier<bool>> {
  const FocusVisibility._({required ValueNotifier<bool> notifier, required super.child})
      : super(notifier: notifier);

  static ValueListenable<bool>? _active;

  static bool of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<FocusVisibility>();
    if (scope == null) {
      return FocusManager.instance.highlightMode != FocusHighlightMode.touch;
    }
    return scope.notifier?.value ?? false;
  }

  static bool get visible =>
      _active?.value ?? FocusManager.instance.highlightMode != FocusHighlightMode.touch;
}

bool showAirBluemFocus(BuildContext context, bool hasFocus) =>
    hasFocus && FocusVisibility.of(context);

/// Crisp focus & shadow tokens:
/// - Artwork/Posters: neutral 2dp outer ring + soft black lift shadow (keeps colors pure).
/// - Nav Icons / Primary Buttons: neutral 2dp outer ring + Sakura glow shadow!
abstract final class AirBluemFocus {
  static const double ringWidth = 2.0;
  static const Duration duration = Duration(milliseconds: 120);

  static Border? ring(
    BuildContext context, {
    required bool focused,
    bool outside = true,
    Color? color,
  }) {
    if (!focused) return null;
    return Border.all(
      color: color ?? Colors.white,
      width: ringWidth,
      strokeAlign: outside ? BorderSide.strokeAlignOutside : BorderSide.strokeAlignInside,
    );
  }

  static List<BoxShadow>? cardShadow({required bool focused}) => focused
      ? const [BoxShadow(color: Color(0x88000000), blurRadius: 16, spreadRadius: 1)]
      : null;

  static List<BoxShadow> sakuraGlow({required bool focused, bool active = false}) {
    if (focused) {
      return [
        BoxShadow(color: AirBluemTheme.primary.withValues(alpha: 0.62), blurRadius: 20, spreadRadius: 1),
        const BoxShadow(color: Color(0x88000000), blurRadius: 12, offset: Offset(0, 4)),
      ];
    }
    if (active) {
      return [
        BoxShadow(color: AirBluemTheme.primary.withValues(alpha: 0.40), blurRadius: 14, offset: const Offset(0, 3)),
      ];
    }
    return const [];
  }
}

/// Drop-in TV & Mobile interactive wrapper with:
/// - Constant widget tree shape (zero poster image re-inflation flicker)
/// - Crisp 2dp outside focus ring + lift shadow (or Sakura glow for buttons/nav)
/// - Zero-jitter smart auto-scroll (centers horizontally; scrolls vertically only if clipped)
/// - Select / Enter / Space activation + KeyRepeatEvent long-press
/// - Tactile subtle press bounce on touch taps (Mobile & iOS polish!)
class AirBluemFocusable extends StatefulWidget {
  final Widget child;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;
  final BorderRadius? borderRadius;
  final bool autofocus;
  final bool sakuraGlow;
  final bool circle;
  final FocusNode? focusNode;
  final ValueChanged<bool>? onFocusChange;

  const AirBluemFocusable({
    super.key,
    required this.child,
    required this.onTap,
    this.onLongPress,
    this.borderRadius,
    this.autofocus = false,
    this.sakuraGlow = false,
    this.circle = false,
    this.focusNode,
    this.onFocusChange,
  });

  @override
  State<AirBluemFocusable> createState() => _AirBluemFocusableState();
}

const AlwaysStoppedAnimation<double> _kRestScale = AlwaysStoppedAnimation<double>(1.0);

class _AirBluemFocusableState extends State<AirBluemFocusable> with SingleTickerProviderStateMixin {
  FocusNode? _ownedNode;
  FocusNode get _node => widget.focusNode ?? (_ownedNode ??= FocusNode());
  bool _focused = false;
  bool _pressed = false;
  bool _selectDown = false;
  bool _longFired = false;
  AnimationController? _pressCtrl;
  Animation<double>? _pressScale;

  @override
  void initState() {
    super.initState();
    if (widget.autofocus) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _node.canRequestFocus) _node.requestFocus();
      });
    }
  }

  @override
  void dispose() {
    _pressCtrl?.dispose();
    _ownedNode?.dispose();
    super.dispose();
  }

  void _setPressed(bool v) {
    if (_pressed == v) return;
    _pressed = v;
    _pressCtrl ??= AnimationController(vsync: this, duration: const Duration(milliseconds: 110));
    _pressScale ??= Tween<double>(begin: 1.0, end: 0.95)
        .animate(CurvedAnimation(parent: _pressCtrl!, curve: Curves.easeOutCubic));
    if (v) {
      _pressCtrl!.forward();
    } else {
      _pressCtrl!.reverse();
    }
    if (mounted) setState(() {});
  }

  void _handleFocus(bool hasFocus) {
    if (!hasFocus) {
      _selectDown = false;
      _longFired = false;
    }
    setState(() => _focused = hasFocus);
    widget.onFocusChange?.call(hasFocus);
    if (hasFocus) _scrollIntoView();
  }

  void _scrollIntoView() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final ro = context.findRenderObject();
      if (ro is! RenderBox || !ro.hasSize || !ro.attached) return;
      const dur = Duration(milliseconds: 280);
      const curve = Curves.fastOutSlowIn;

      Scrollable.maybeOf(context, axis: Axis.horizontal)
          ?.position
          .ensureVisible(ro, alignment: 0.45, duration: dur, curve: curve);

      final vScroll = Scrollable.maybeOf(context, axis: Axis.vertical);
      if (vScroll != null && vScroll.context.mounted) {
        final sBox = vScroll.context.findRenderObject();
        if (sBox is RenderBox && sBox.hasSize && sBox.attached) {
          final hScroll = Scrollable.maybeOf(context, axis: Axis.horizontal);
          final targetCtx = (hScroll != null && hScroll.context.mounted) ? hScroll.context : context;
          final targetRo = targetCtx.findRenderObject();
          if (targetRo is RenderBox && targetRo.hasSize && targetRo.attached) {
            try {
              final top = targetRo.localToGlobal(Offset.zero, ancestor: sBox).dy;
              final bot = top + targetRo.size.height;
              if (top < 12 || bot > sBox.size.height - 12) {
                vScroll.position.ensureVisible(targetRo, alignment: 0.38, duration: dur, curve: curve);
              }
            } catch (_) {}
          }
        }
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final radius = widget.circle ? null : (widget.borderRadius ?? BorderRadius.circular(13));
    return Focus(
      focusNode: _node,
      onFocusChange: _handleFocus,
      onKeyEvent: (_, event) {
        if (event.logicalKey == LogicalKeyboardKey.select ||
            event.logicalKey == LogicalKeyboardKey.enter ||
            event.logicalKey == LogicalKeyboardKey.space) {
          if (event is KeyDownEvent) {
            if (widget.onLongPress == null) {
              HapticFeedback.selectionClick();
              widget.onTap();
              return KeyEventResult.handled;
            }
            _selectDown = true;
            _longFired = false;
            return KeyEventResult.handled;
          } else if (event is KeyRepeatEvent) {
            if (_selectDown && !_longFired && widget.onLongPress != null) {
              _longFired = true;
              widget.onLongPress!();
            }
            return KeyEventResult.handled;
          } else if (event is KeyUpEvent) {
            if (_selectDown && !_longFired) {
              HapticFeedback.selectionClick();
              widget.onTap();
            }
            _selectDown = false;
            _longFired = false;
            return KeyEventResult.handled;
          }
        }
        return KeyEventResult.ignored;
      },
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _setPressed(true),
        onTapUp: (_) => _setPressed(false),
        onTapCancel: () => _setPressed(false),
        onTap: () {
          HapticFeedback.selectionClick();
          widget.onTap();
        },
        onLongPress: widget.onLongPress,
        child: Builder(
          builder: (ctx) {
            final show = showAirBluemFocus(ctx, _focused);
            final shadows = widget.sakuraGlow
                ? AirBluemFocus.sakuraGlow(focused: show, active: _pressed)
                : AirBluemFocus.cardShadow(focused: show);
            return ScaleTransition(
              scale: _pressScale ?? _kRestScale,
              child: Container(
                decoration: BoxDecoration(
                  shape: widget.circle ? BoxShape.circle : BoxShape.rectangle,
                  borderRadius: radius,
                  boxShadow: shadows,
                ),
                foregroundDecoration: BoxDecoration(
                  shape: widget.circle ? BoxShape.circle : BoxShape.rectangle,
                  borderRadius: radius,
                  border: AirBluemFocus.ring(ctx, focused: show, outside: true),
                ),
                child: widget.child,
              ),
            );
          },
        ),
      ),
    );
  }
}

/// Strict row-by-row UP/DOWN focus traversal so uneven grids never jump diagonally.
class RowTraversalPolicy extends ReadingOrderTraversalPolicy {
  RowTraversalPolicy({super.requestFocusCallback});

  @override
  bool inDirection(FocusNode currentNode, TraversalDirection direction) {
    final down = direction == TraversalDirection.down;
    if (!down && direction != TraversalDirection.up) {
      return super.inDirection(currentNode, direction);
    }
    final scope = currentNode.nearestScope;
    final focused = scope?.focusedChild;
    if (scope == null || focused == null) return super.inDirection(currentNode, direction);
    final from = focused.rect;
    final beyond = [
      for (final node in scope.traversalDescendants)
        if (node != focused &&
            FocusTraversalGroup.maybeOfNode(node) == this &&
            (down ? node.rect.center.dy > from.bottom : node.rect.center.dy < from.top))
          node,
    ];
    if (beyond.isEmpty) return super.inDirection(currentNode, direction);

    double rise(FocusNode n) => (n.rect.center.dy - from.center.dy).abs();
    final nearest = beyond.reduce((a, b) => rise(a) <= rise(b) ? a : b).rect;
    double across(FocusNode n) => (n.rect.center.dx - from.center.dx).abs();
    final target = beyond
        .where((n) => n.rect.top < nearest.bottom && n.rect.bottom > nearest.top)
        .reduce((a, b) => across(a) <= across(b) ? a : b);

    invalidateScopeData(scope);
    requestFocusCallback(
      target,
      alignmentPolicy:
          down ? ScrollPositionAlignmentPolicy.keepVisibleAtEnd : ScrollPositionAlignmentPolicy.keepVisibleAtStart,
    );
    return true;
  }
}

/// Gives 960x540dp Android TVs a roomy 1280dp desktop-like canvas while bypassing automatically
/// during video playback so 4K hardware surfaces stay pixel-perfect 1:1.
const double kTvLogicalWidth = 1280;

class TvLogicalScale extends StatelessWidget {
  final bool enabled;
  final bool bypass;
  final Widget child;

  const TvLogicalScale({
    super.key,
    required this.enabled,
    this.bypass = false,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    if (!enabled || bypass) return child;
    final media = MediaQuery.of(context);
    final size = media.size;
    if (size.width <= 0) return child;
    final scale = size.width / kTvLogicalWidth;
    if (scale >= 1.0) return child;
    final logical = size / scale;
    return MediaQuery(
      data: media.copyWith(
        size: logical,
        padding: media.padding / scale,
        viewPadding: media.viewPadding / scale,
        viewInsets: media.viewInsets / scale,
        systemGestureInsets: media.systemGestureInsets / scale,
        textScaler: TextScaler.noScaling,
      ),
      child: FittedBox(
        fit: BoxFit.fill,
        alignment: Alignment.topLeft,
        child: SizedBox(width: logical.width, height: logical.height, child: child),
      ),
    );
  }
}
