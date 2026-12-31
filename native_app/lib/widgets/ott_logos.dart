import 'package:flutter/material.dart';
import '../theme.dart';

class OttBrandLogoWidget extends StatelessWidget {
  final String id;
  const OttBrandLogoWidget({super.key, required this.id});

  @override
  Widget build(BuildContext context) {
    switch (id) {
      case 'all':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 18,
              height: 18,
              child: GridView.count(
                crossAxisCount: 2,
                mainAxisSpacing: 2,
                crossAxisSpacing: 2,
                physics: const NeverScrollableScrollPhysics(),
                children: List.generate(
                  4,
                  (i) => Container(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(2.5),
                      gradient: i == 0 ? AirBluemTheme.brandGradient : null,
                      color: i == 0 ? null : AirBluemTheme.primary.withValues(alpha: i == 3 ? 0.55 : 0.8),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 7),
            const Text('All Apps', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Colors.white)),
          ],
        );

      case 'nfx':
        return const Text(
          'NETFLIX',
          style: TextStyle(
            fontSize: 16.5,
            fontWeight: FontWeight.w900,
            letterSpacing: 1.0,
            color: Color(0xFFE50914),
            shadows: [Shadow(color: Color(0x66E50914), blurRadius: 8)],
          ),
        );

      case 'amp':
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('prime video', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Colors.white, height: 1)),
            const SizedBox(height: 2),
            CustomPaint(size: const Size(54, 7), painter: _PrimeSmilePainter()),
          ],
        );

      case 'dnp':
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Disney',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic, color: Colors.white),
            ),
            Text(
              '+',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: Color(0xFF38BDF8)),
            ),
          ],
        );

      case 'atp':
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.apple_rounded, size: 19, color: Colors.white),
            SizedBox(width: 2),
            Text('tv+', style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: -0.4)),
          ],
        );

      case 'hbm':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('m', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Colors.white)),
            Stack(
              alignment: Alignment.center,
              children: [
                const Text('a', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Colors.white)),
                Container(width: 4.5, height: 4.5, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFF6366F1))),
              ],
            ),
            const Text('x', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Colors.white)),
          ],
        );

      case 'hstzee':
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.star_rounded, size: 18, color: Color(0xFFEC4899)),
            SizedBox(width: 3),
            Text('hotstar+', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),
          ],
        );

      case 'mubi':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('MUBI', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w900, letterSpacing: 1.4, color: Colors.white)),
            const SizedBox(width: 6),
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(children: [_dot(), _dot()]),
                Row(children: [_dot(), _dot(), _dot()]),
                Row(children: [_dot(), _dot()]),
              ],
            ),
          ],
        );

      case 'cru':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 15,
              height: 15,
              decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFFF47521)),
              child: Align(
                alignment: const Alignment(0.3, 0.2),
                child: Container(width: 7.5, height: 7.5, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFF0B0B12))),
              ),
            ),
            const SizedBox(width: 6),
            const Text('crunchyroll', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Colors.white)),
          ],
        );

      case 'imdb':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(color: const Color(0xFFF5C518), borderRadius: BorderRadius.circular(4)),
              child: const Text('IMDb', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900, color: Colors.black)),
            ),
            const SizedBox(width: 5),
            const Text('TOP', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w900, color: Colors.white)),
          ],
        );

      case 'rt':
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(width: 14, height: 14, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFFFA320A))),
            const SizedBox(width: 6),
            const Text('Fresh Hits', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Colors.white)),
          ],
        );

      case 'anime':
      default:
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.auto_awesome_rounded, size: 15, color: Color(0xFFC084FC)),
            SizedBox(width: 5),
            Text('Anime', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Colors.white)),
          ],
        );
    }
  }

  Widget _dot() => Container(
        width: 3.4,
        height: 3.4,
        margin: const EdgeInsets.all(0.8),
        decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),
      );
}

class _PrimeSmilePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final p = Path()
      ..moveTo(4, 1)
      ..quadraticBezierTo(size.width * 0.5, size.height + 2, size.width - 5, 1);
    canvas.drawPath(
      p,
      Paint()
        ..color = const Color(0xFF00A8E1)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.1
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
