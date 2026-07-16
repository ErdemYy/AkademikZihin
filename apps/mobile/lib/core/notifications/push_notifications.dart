import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../network/academic_repository.dart';

enum DeepLinkDestination { assignments, exams, studyPlan, notifications, email }

class NotificationDeepLink {
  const NotificationDeepLink(this.destination, this.entityId);
  final DeepLinkDestination destination;
  final String? entityId;

  static NotificationDeepLink? parse(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    final uri = Uri.tryParse(raw);
    if (uri == null) return null;
    if (uri.scheme != 'akademikzihin' || uri.host != 'open') return null;
    final type = uri.queryParameters['type'] ?? uri.pathSegments.firstOrNull;
    final id =
        uri.queryParameters['id'] ?? uri.pathSegments.skip(1).firstOrNull;
    return switch (type) {
      'assignment' || 'assignments' => NotificationDeepLink(
        DeepLinkDestination.assignments,
        id,
      ),
      'exam' || 'exams' => NotificationDeepLink(DeepLinkDestination.exams, id),
      'study_task' ||
      'study-plan' => NotificationDeepLink(DeepLinkDestination.studyPlan, id),
      'notification' || 'notifications' => NotificationDeepLink(
        DeepLinkDestination.notifications,
        id,
      ),
      'email_extraction' ||
      'email' => NotificationDeepLink(DeepLinkDestination.email, id),
      _ => null,
    };
  }
}

abstract interface class PushTokenSource {
  Future<String?> token();
  Stream<String> get tokenRefreshes;
  Stream<String> get notificationLinks;
}

class FirebasePushTokenSource implements PushTokenSource {
  FirebasePushTokenSource._(this._messaging);
  final FirebaseMessaging _messaging;

  static Future<FirebasePushTokenSource?> create() async {
    try {
      await Firebase.initializeApp();
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, badge: true, sound: true);
      return FirebasePushTokenSource._(messaging);
    } on Object {
      return null;
    }
  }

  @override
  Future<String?> token() => _messaging.getToken();
  @override
  Stream<String> get tokenRefreshes => _messaging.onTokenRefresh;
  @override
  Stream<String> get notificationLinks => FirebaseMessaging.onMessageOpenedApp
      .map((message) => message.data['deep_link'] as String?)
      .where((value) => value != null)
      .cast<String>();
}

class MockPushTokenSource implements PushTokenSource {
  MockPushTokenSource({this.value = 'mock-fcm-token-for-local-tests'});
  final String? value;
  final StreamController<String> _refreshes = StreamController.broadcast();
  final StreamController<String> _links = StreamController.broadcast();
  @override
  Future<String?> token() async => value;
  @override
  Stream<String> get tokenRefreshes => _refreshes.stream;
  @override
  Stream<String> get notificationLinks => _links.stream;
  void refresh(String token) => _refreshes.add(token);
  void open(String link) => _links.add(link);
}

class PushNotificationCoordinator {
  PushNotificationCoordinator(
    this._repository,
    this._source, {
    required this.onDeepLink,
  });

  final AcademicRepository _repository;
  final PushTokenSource _source;
  final ValueChanged<NotificationDeepLink> onDeepLink;
  StreamSubscription<String>? _refreshSubscription;
  StreamSubscription<String>? _linkSubscription;
  String? _deviceId;

  Future<void> start() async {
    final token = await _source.token();
    if (token != null) await _register(token);
    _refreshSubscription = _source.tokenRefreshes.listen(_register);
    _linkSubscription = _source.notificationLinks.listen((raw) {
      final link = NotificationDeepLink.parse(raw);
      if (link != null) onDeepLink(link);
    });
  }

  Future<void> _register(String token) async {
    _deviceId = await _repository.registerPushToken(
      token,
      defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
    );
  }

  Future<void> stop({bool revoke = true}) async {
    await _refreshSubscription?.cancel();
    await _linkSubscription?.cancel();
    if (revoke && _deviceId != null) {
      await _repository.revokePushDevice(_deviceId!);
    }
    _deviceId = null;
  }
}
