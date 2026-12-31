import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class TvDeviceInfo {
  final bool isTv;
  final bool isLowRam;
  final int physicalRamMb;

  const TvDeviceInfo({
    this.isTv = false,
    this.isLowRam = false,
    this.physicalRamMb = 0,
  });

  bool get isLowEnd => isLowRam || (physicalRamMb > 0 && physicalRamMb < 2048);

  static const _channel = MethodChannel('app.airbluem/device');

  static Future<TvDeviceInfo> detect() async {
    if (kIsWeb) return const TvDeviceInfo();
    if (!Platform.isAndroid) return const TvDeviceInfo();
    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>('getDeviceInfo');
      if (raw != null) {
        return TvDeviceInfo(
          isTv: raw['isTv'] == true,
          isLowRam: raw['isLowRam'] == true,
          physicalRamMb: raw['physicalRamMb'] is num ? (raw['physicalRamMb'] as num).toInt() : 0,
        );
      }
    } catch (_) {
      // Fallback gracefully when native channel isn't scaffolded (e.g. unit tests / desktop)
    }
    return const TvDeviceInfo();
  }
}

class TvDeviceScope extends InheritedWidget {
  final TvDeviceInfo info;
  const TvDeviceScope({super.key, required this.info, required super.child});

  static TvDeviceInfo of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<TvDeviceScope>();
    return scope?.info ?? const TvDeviceInfo();
  }

  @override
  bool updateShouldNotify(TvDeviceScope oldWidget) =>
      info.isTv != oldWidget.info.isTv ||
      info.isLowRam != oldWidget.info.isLowRam ||
      info.physicalRamMb != oldWidget.info.physicalRamMb;
}
