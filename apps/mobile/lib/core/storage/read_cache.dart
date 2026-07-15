import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

class CachedAcademicData {
  const CachedAcademicData({required this.data, required this.savedAt});

  final Map<String, dynamic> data;
  final DateTime savedAt;

  bool get isStale =>
      DateTime.now().difference(savedAt) > const Duration(minutes: 15);
}

abstract interface class AcademicReadCache {
  Future<CachedAcademicData?> read(String userId);
  Future<void> write(String userId, Map<String, dynamic> data);
  Future<void> clear(String userId);
}

class PreferencesAcademicReadCache implements AcademicReadCache {
  PreferencesAcademicReadCache(this._preferences);

  final SharedPreferencesAsync _preferences;
  String _key(String userId) => 'academic-cache-v1-$userId';

  @override
  Future<void> clear(String userId) => _preferences.remove(_key(userId));

  @override
  Future<CachedAcademicData?> read(String userId) async {
    final raw = await _preferences.getString(_key(userId));
    if (raw == null) return null;
    try {
      final value = jsonDecode(raw) as Map<String, dynamic>;
      return CachedAcademicData(
        data: value['data'] as Map<String, dynamic>,
        savedAt: DateTime.parse(value['savedAt'] as String),
      );
    } on Object {
      await clear(userId);
      return null;
    }
  }

  @override
  Future<void> write(String userId, Map<String, dynamic> data) =>
      _preferences.setString(
        _key(userId),
        jsonEncode({'data': data, 'savedAt': DateTime.now().toIso8601String()}),
      );
}

class MemoryAcademicReadCache implements AcademicReadCache {
  final Map<String, CachedAcademicData> _values = {};

  @override
  Future<void> clear(String userId) async => _values.remove(userId);

  @override
  Future<CachedAcademicData?> read(String userId) async => _values[userId];

  @override
  Future<void> write(String userId, Map<String, dynamic> data) async {
    _values[userId] = CachedAcademicData(data: data, savedAt: DateTime.now());
  }
}
