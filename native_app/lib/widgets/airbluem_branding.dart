import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme.dart';

class AirBluemPrismIcon extends StatelessWidget {
  final double size;
  const AirBluemPrismIcon({super.key, this.size = 40});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _PrismPainter(),
    );
  }
}

class _PrismPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 96.0;
    final rr = RRect.fromRectAndRadius(
      Rect.fromLTWH(6 * s, 6 * s, 84 * s, 84 * s),
      Radius.circular(24 * s),
    );
    canvas.drawRRect(rr, Paint()..color = const Color(0xFF0B0712));
    canvas.drawRRect(
      rr,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.8 * s
        ..shader = const LinearGradient(
          colors: [AirBluemTheme.primary, Color(0xFFC084FC), AirBluemTheme.secondary],
        ).createShader(Rect.fromLTWH(0, 0, size.width, size.height)),
    );

    final arc = Path()
      ..moveTo(23 * s, 64 * s)
      ..cubicTo(19 * s, 41 * s, 36 * s, 21 * s, 60 * s, 21 * s)
      ..cubicTo(66 * s, 21 * s, 71 * s, 22 * s, 75 * s, 25 * s);
    canvas.drawPath(
      arc,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.4 * s
        ..strokeCap = StrokeCap.round
        ..shader = const LinearGradient(
          colors: [AirBluemTheme.primary, AirBluemTheme.secondary],
        ).createShader(Rect.fromLTWH(0, 0, size.width, size.height)),
    );

    final play = Path()
      ..moveTo(39 * s, 33 * s)
      ..lineTo(68 * s, 49 * s)
      ..lineTo(39 * s, 65 * s)
      ..close();
    canvas.drawPath(
      play,
      Paint()
        ..shader = const LinearGradient(
          colors: [Color(0xFF60A5FA), Color(0xFF38BDF8)],
        ).createShader(Rect.fromLTWH(39 * s, 33 * s, 30 * s, 32 * s)),
    );

    // 5-petal Sakura blossom accent
    final fc = Offset(68 * s, 27 * s);
    for (var i = 0; i < 5; i++) {
      canvas.save();
      canvas.translate(fc.dx, fc.dy);
      canvas.rotate(i * (2 * math.pi / 5));
      final p = Path()
        ..moveTo(0, -10.5 * s)
        ..cubicTo(4 * s, -8.5 * s, 4.5 * s, -2.5 * s, 0, 0)
        ..cubicTo(-4.5 * s, -2.5 * s, -4 * s, -8.5 * s, 0, -10.5 * s);
      canvas.drawPath(p, Paint()..color = i.isEven ? AirBluemTheme.primary : const Color(0xFFFFB3D1));
      canvas.restore();
    }
    canvas.drawCircle(fc, 2.6 * s, Paint()..color = const Color(0xFFFEF08A));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class SakuraPetalRain extends StatefulWidget {
  final int count;
  final double opacity;
  const SakuraPetalRain({super.key, this.count = 16, this.opacity = 0.85});

  @override
  State<SakuraPetalRain> createState() => _SakuraPetalRainState();
}

class _SakuraPetalRainState extends State<SakuraPetalRain> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(seconds: 7))..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: _ctrl,
        builder: (_, __) => CustomPaint(
          painter: _PetalRainPainter(progress: _ctrl.value, count: widget.count, opacity: widget.opacity),
          size: Size.infinite,
        ),
      ),
    );
  }
}

class _PetalRainPainter extends CustomPainter {
  final double progress;
  final int count;
  final double opacity;
  _PetalRainPainter({required this.progress, required this.count, required this.opacity});

  @override
  void paint(Canvas canvas, Size size) {
    for (var i = 0; i < count; i++) {
      final seed = (i * 0.6180339887) % 1.0;
      final t = (progress + seed) % 1.0;
      final x = (size.width * ((i * 0.13 + 0.05) % 1.0)) - math.sin(t * math.pi * 2 + i) * 32 - t * 48;
      final y = -20 + t * (size.height + 40);
      final alpha = (math.sin(t * math.pi) * opacity).clamp(0.0, 1.0);
      final color = (i % 4 == 0 ? const Color(0xFF93C5FD) : const Color(0xFFFFB3D1)).withValues(alpha: alpha);

      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(t * math.pi * 2.5 + i);
      canvas.drawOval(
        Rect.fromCenter(center: Offset.zero, width: 9 + (i % 3) * 2.5, height: 5.5 + (i % 2) * 1.5),
        Paint()..color = color,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _PetalRainPainter old) => old.progress != progress;
}

class AirBluemWordmark extends StatelessWidget {
  final double fontSize;
  const AirBluemWordmark({super.key, this.fontSize = 22});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        AirBluemPrismIcon(size: fontSize * 1.25),
        const SizedBox(width: 7),
        RichText(
          text: TextSpan(
            style: TextStyle(fontSize: fontSize, fontWeight: FontWeight.w900, letterSpacing: -0.6),
            children: const [
              TextSpan(text: 'Air', style: TextStyle(color: Colors.white)),
              TextSpan(text: 'Bluem', style: TextStyle(color: AirBluemTheme.primary)),
            ],
          ),
        ),
      ],
    );
  }
}

Future<void> showDisclaimerDialog(BuildContext context) {
  return showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: AirBluemTheme.bgElevated,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: AirBluemTheme.borderStrong),
      ),
      title: const Text('Disclaimer', style: TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
      content: const Text(
        'AirBluem does not host, store, upload, or publish any media files. It is a client player that aggregates publicly available metadata, catalogs, subtitles, and user-configured third-party extensions/streams. Users are responsible for complying with local copyright laws.',
        style: TextStyle(fontSize: 13.5, height: 1.5, color: AirBluemTheme.textMuted),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('Close', style: TextStyle(color: AirBluemTheme.primary, fontWeight: FontWeight.w700)),
        ),
      ],
    ),
  );
}
