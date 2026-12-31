import 'package:flutter/material.dart';

class AirBluemTheme {
  static const Color bg = Color(0xFF000000);
  static const Color bgElevated = Color(0xFF0A0A10);
  static const Color surface = Color(0xFF11111A);
  static const Color surface2 = Color(0xFF191926);
  static const Color border = Color(0x1CFFFFFF);
  static const Color borderStrong = Color(0x30FFFFFF);
  static const Color primary = Color(0xFFFF6B9D); // Sakura Pink
  static const Color secondary = Color(0xFF4CA8FF); // Sky Blue
  static const Color success = Color(0xFF10B981);
  static const Color danger = Color(0xFFEF4444);
  static const Color amber = Color(0xFFF5C518);
  static const Color text = Color(0xFFFBFCFE);
  static const Color textMuted = Color(0xFFB6BCC8);
  static const Color textSubtle = Color(0xFF858D9E);

  static const LinearGradient brandGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primary, secondary],
  );

  static const LinearGradient cardGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xF0161622), Color(0xF00A0A10)],
  );

  static BoxDecoration glassCard({
    double radius = 14,
    Color? borderColor,
    bool active = false,
  }) =>
      BoxDecoration(
        gradient: active
            ? LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  (borderColor ?? primary).withValues(alpha: 0.24),
                  const Color(0xE80A0A12),
                ],
              )
            : cardGradient,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(
          color: borderColor ?? (active ? primary : border),
          width: active ? 1.5 : 1,
        ),
        boxShadow: [
          BoxShadow(
            color: active
                ? (borderColor ?? primary).withValues(alpha: 0.24)
                : Colors.black.withValues(alpha: 0.65),
            blurRadius: active ? 20 : 14,
            offset: const Offset(0, 6),
          ),
        ],
      );

  static ThemeData darkTheme() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: bg,
      canvasColor: bg,
      colorScheme: const ColorScheme.dark(
        primary: primary,
        secondary: secondary,
        surface: surface,
        error: danger,
        onPrimary: Colors.white,
        onSurface: text,
      ),
      focusColor: primary.withValues(alpha: 0.35),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        foregroundColor: text,
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: border),
        ),
      ),
      textTheme: const TextTheme(
        headlineLarge: TextStyle(color: text, fontWeight: FontWeight.w900, letterSpacing: -0.5),
        headlineMedium: TextStyle(color: text, fontWeight: FontWeight.w800),
        titleLarge: TextStyle(color: text, fontWeight: FontWeight.w700),
        titleMedium: TextStyle(color: text, fontWeight: FontWeight.w600),
        bodyLarge: TextStyle(color: text),
        bodyMedium: TextStyle(color: textMuted),
        bodySmall: TextStyle(color: textSubtle),
      ),
    );
  }
}
