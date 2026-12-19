import 'package:flutter/services.dart';

class NativeBridge {
  static const MethodChannel _channel = MethodChannel('com.kairoos.app/native');

  /// Retrieve text or URL shared to KairoOS via Android Share Sheet or Quick Tile action.
  static Future<Map<String, String>?> consumeInitialIntent() async {
    try {
      final result = await _channel.invokeMapMethod<String, String>('consumeInitialIntent');
      return result;
    } on PlatformException {
      return null;
    } on MissingPluginException {
      return null;
    }
  }

  /// Request Android 13+ notification permission via native channel when starting focus alerts.
  static Future<bool> requestNotificationPermission() async {
    try {
      final granted = await _channel.invokeMethod<bool>('requestNotificationPermission');
      return granted ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }
}
