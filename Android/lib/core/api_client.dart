import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;
  final dynamic detail;

  ApiException(this.statusCode, this.message, [this.detail]);

  @override
  String toString() => 'ApiException($statusCode): $message';
}

class KairoApiClient {
  static const _accessKey = 'kairoos_access_token';
  static const _refreshKey = 'kairoos_refresh_token';
  static const _workspaceKey = 'kairoos_workspace_id';
  static const _baseUrlKey = 'kairoos_api_base_url';

  static const defaultBaseUrl = 'https://kairoos-api.onrender.com/api/v1';

  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();
  final http.Client _http = http.Client();

  Future<String> getBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_baseUrlKey);
    if (saved == null || saved.isEmpty || saved == 'http://10.0.2.2:8000/api/v1') {
      return defaultBaseUrl;
    }
    return saved;
  }

  Future<void> setBaseUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_baseUrlKey, url.trim().replaceAll(RegExp(r'/+$'), ''));
  }

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
    String? workspaceId,
  }) async {
    await _secureStorage.write(key: _accessKey, value: accessToken);
    await _secureStorage.write(key: _refreshKey, value: refreshToken);
    if (workspaceId != null) {
      await _secureStorage.write(key: _workspaceKey, value: workspaceId);
    }
  }

  Future<void> clearTokens() async {
    await _secureStorage.delete(key: _accessKey);
    await _secureStorage.delete(key: _refreshKey);
    await _secureStorage.delete(key: _workspaceKey);
  }

  Future<bool> hasSession() async {
    final token = await _secureStorage.read(key: _accessKey);
    return token != null && token.isNotEmpty;
  }

  Future<bool> _refreshTokens() async {
    final refresh = await _secureStorage.read(key: _refreshKey);
    if (refresh == null || refresh.isEmpty) return false;
    final base = await getBaseUrl();
    final resp = await _http
        .post(
          Uri.parse('$base/auth/refresh'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'refresh_token': refresh}),
        )
        .timeout(const Duration(seconds: 65));
    if (resp.statusCode != 200) {
      await clearTokens();
      return false;
    }
    final data = jsonDecode(resp.body) as Map<String, dynamic>;
    await saveTokens(
      accessToken: data['access_token'] as String,
      refreshToken: data['refresh_token'] as String,
      workspaceId: (data['workspace'] as Map<String, dynamic>?)?['id'] as String?,
    );
    return true;
  }

  Future<dynamic> request(
    String method,
    String path, {
    Object? body,
    bool retryOn401 = true,
  }) async {
    final base = await getBaseUrl();
    final access = await _secureStorage.read(key: _accessKey);
    final wid = await _secureStorage.read(key: _workspaceKey);

    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (access != null && access.isNotEmpty) 'Authorization': 'Bearer $access',
      if (wid != null && wid.isNotEmpty) 'X-Workspace-Id': wid,
    };

    final uri = Uri.parse('$base$path');
    late http.Response resp;
    const reqTimeout = Duration(seconds: 65);

    switch (method.toUpperCase()) {
      case 'GET':
        resp = await _http.get(uri, headers: headers).timeout(reqTimeout);
        break;
      case 'POST':
        resp = await _http
            .post(uri, headers: headers, body: body != null ? jsonEncode(body) : null)
            .timeout(reqTimeout);
        break;
      case 'PATCH':
        resp = await _http
            .patch(uri, headers: headers, body: body != null ? jsonEncode(body) : null)
            .timeout(reqTimeout);
        break;
      case 'DELETE':
        resp = await _http.delete(uri, headers: headers).timeout(reqTimeout);
        break;
      default:
        throw ArgumentError('Unsupported HTTP method: $method');
    }

    if (resp.statusCode == 401 && retryOn401 && await _refreshTokens()) {
      return request(method, path, body: body, retryOn401: false);
    }

    dynamic decoded;
    if (resp.body.isNotEmpty) {
      try {
        decoded = jsonDecode(resp.body);
      } catch (_) {
        decoded = resp.body;
      }
    }

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final msg = decoded is Map && decoded['detail'] is String
          ? decoded['detail'] as String
          : 'Request failed (${resp.statusCode})';
      throw ApiException(resp.statusCode, msg, decoded);
    }
    return decoded;
  }
}
