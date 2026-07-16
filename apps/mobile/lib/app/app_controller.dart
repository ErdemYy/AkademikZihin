import 'dart:typed_data';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';

import '../core/network/academic_repository.dart';
import '../core/notifications/push_notifications.dart';
import '../core/storage/read_cache.dart';

enum AppSection {
  dashboard,
  schedule,
  courses,
  assignments,
  exams,
  studyPlan,
  focus,
  grades,
  attendance,
  documents,
  quizzes,
  flashcards,
  rag,
  analytics,
  email,
  notifications,
  settings,
}

abstract interface class NetworkStatus {
  Future<bool> get isOnline;
}

class ConnectivityNetworkStatus implements NetworkStatus {
  @override
  Future<bool> get isOnline async => !(await Connectivity().checkConnectivity())
      .contains(ConnectivityResult.none);
}

class AlwaysOnlineStatus implements NetworkStatus {
  const AlwaysOnlineStatus();
  @override
  Future<bool> get isOnline async => true;
}

class AppController extends ChangeNotifier {
  AppController({
    required this.repository,
    required this.cache,
    required this.networkStatus,
    required this.pushSource,
  });

  final AcademicRepository repository;
  final AcademicReadCache cache;
  final NetworkStatus networkStatus;
  final PushTokenSource pushSource;

  bool loading = true;
  bool stale = false;
  String? errorMessage;
  String? notice;
  ThemeMode themeMode = ThemeMode.system;
  AppSection section = AppSection.dashboard;
  String? selectedEntityId;
  Map<String, dynamic> data = _emptyData;
  PushNotificationCoordinator? _push;
  String? activeQuizId;
  String? activeAttemptId;
  List<Map<String, dynamic>> quizQuestions = [];
  Map<String, dynamic>? ragResponse;

  static Map<String, dynamic> get _emptyData => {
    'courses': <Map<String, dynamic>>[],
    'schedules': <Map<String, dynamic>>[],
    'assignments': <Map<String, dynamic>>[],
    'exams': <Map<String, dynamic>>[],
    'plans': <Map<String, dynamic>>[],
    'studyTasks': <Map<String, dynamic>>[],
    'notifications': <Map<String, dynamic>>[],
    'studySessions': <Map<String, dynamic>>[],
    'gradeComponents': <Map<String, dynamic>>[],
    'attendanceSummaries': <Map<String, dynamic>>[],
    'documents': <Map<String, dynamic>>[],
    'summaries': <Map<String, dynamic>>[],
    'concepts': <Map<String, dynamic>>[],
    'quizzes': <Map<String, dynamic>>[],
    'flashcards': <Map<String, dynamic>>[],
    'learningProgress': <Map<String, dynamic>>[],
    'ragConversations': <Map<String, dynamic>>[],
    'ragMessages': <Map<String, dynamic>>[],
    'ragCitations': <Map<String, dynamic>>[],
    'analyticsSnapshot': <String, dynamic>{},
    'weeklyReports': <Map<String, dynamic>>[],
    'weeklyReportMetrics': <Map<String, dynamic>>[],
    'academicGoals': <Map<String, dynamic>>[],
    'emailMessages': <Map<String, dynamic>>[],
    'emailExtractions': <Map<String, dynamic>>[],
    'gpa': <String, dynamic>{},
    'preferences': <String, dynamic>{},
  };

  bool get authenticated => repository.currentUserId != null;
  List<Map<String, dynamic>> rows(String key) =>
      (data[key] as List? ?? const []).cast<Map<String, dynamic>>();
  Map<String, dynamic> get preferences =>
      (data['preferences'] as Map? ?? const {}).cast<String, dynamic>();

  Future<void> initialize() async {
    loading = true;
    notifyListeners();
    try {
      await repository.initialize();
      if (authenticated) {
        await load();
        await _startPush();
      }
    } on Object catch (error) {
      errorMessage = _friendly(error);
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> signIn(String email, String password) =>
      _auth(() => repository.signIn(email.trim(), password));

  Future<void> signUp(String email, String password) =>
      _auth(() => repository.signUp(email.trim(), password));

  Future<void> _auth(Future<void> Function() operation) async {
    loading = true;
    errorMessage = null;
    notifyListeners();
    try {
      await operation();
      if (!authenticated) {
        notice = 'E-posta doğrulama bağlantısı gönderildi.';
        return;
      }
      await load();
      await _startPush();
    } on Object catch (error) {
      errorMessage = _friendly(error);
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> resetPassword(String email) async {
    try {
      await repository.sendPasswordReset(email.trim());
      notice = 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.';
      errorMessage = null;
    } on Object catch (error) {
      errorMessage = _friendly(error);
    }
    notifyListeners();
  }

  Future<void> signOut() async {
    loading = true;
    notifyListeners();
    try {
      await _push?.stop();
      final userId = repository.currentUserId;
      await repository.signOut();
      if (userId != null) await cache.clear(userId);
      data = _emptyData;
      section = AppSection.dashboard;
    } on Object catch (error) {
      errorMessage = _friendly(error);
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> load() async {
    final userId = repository.currentUserId;
    if (userId == null) return;
    errorMessage = null;
    try {
      if (!await networkStatus.isOnline) throw const OfflineMutationException();
      data = await repository.loadAcademicData();
      stale = false;
      await cache.write(userId, data);
    } on Object catch (error) {
      final cached = await cache.read(userId);
      if (cached == null) {
        errorMessage = _friendly(error);
        data = _emptyData;
      } else {
        data = cached.data;
        stale = true;
        notice = cached.isStale
            ? 'Çevrimdışı: gösterilen veriler 15 dakikadan eski.'
            : 'Çevrimdışı: son başarılı veriler gösteriliyor.';
      }
    }
    notifyListeners();
  }

  Future<void> _mutation(
    Future<void> Function() operation,
    String success,
  ) async {
    errorMessage = null;
    notice = null;
    if (!await networkStatus.isOnline) {
      errorMessage = const OfflineMutationException().toString();
      notifyListeners();
      return;
    }
    try {
      await operation();
      notice = success;
      await load();
    } on Object catch (error) {
      errorMessage = _friendly(error);
      notifyListeners();
    }
  }

  Future<void> saveAssignment(Map<String, dynamic> value) =>
      _mutation(() => repository.saveAssignment(value), 'Ödev kaydedildi.');
  Future<void> completeAssignment(String id) =>
      _mutation(() => repository.completeAssignment(id), 'Ödev tamamlandı.');
  Future<void> saveExam(Map<String, dynamic> value) =>
      _mutation(() => repository.saveExam(value), 'Sınav kaydedildi.');
  Future<void> approvePlan(String id) => _mutation(
    () => repository.approveStudyPlan(id),
    'Çalışma planı onaylandı.',
  );
  Future<void> savePreferences(Map<String, dynamic> value) => _mutation(
    () => repository.updateNotificationPreferences(value),
    'Bildirim tercihleri güncellendi.',
  );
  Future<void> markNotificationRead(String id) => _mutation(
    () => repository.markNotificationRead(id),
    'Bildirim okundu olarak işaretlendi.',
  );
  Future<void> startFocusSession() =>
      _mutation(repository.startFocusSession, 'Odak oturumu başlatıldı.');
  Future<void> transitionFocusSession(
    String id,
    int version,
    String operation,
  ) => _mutation(
    () => repository.transitionFocusSession(id, version, operation),
    'Oturum güncellendi.',
  );
  Future<void> uploadDocument(String name, Uint8List bytes) => _mutation(
    () => repository.uploadDocument(name, bytes),
    'Belge güvenle yüklendi ve işlendi.',
  );
  Future<void> retryDocument(String id) => _mutation(
    () => repository.retryDocument(id),
    'Belge yeniden işleme kuyruğuna alındı.',
  );
  Future<void> generateWeeklyReport() =>
      _mutation(repository.generateWeeklyReport, 'Haftalık rapor oluşturuldu.');
  Future<void> confirmEmailExtraction(String id) => _mutation(
    () => repository.confirmEmailExtraction(id),
    'E-posta taslağı onaylandı.',
  );
  Future<void> rejectEmailExtraction(String id) => _mutation(
    () => repository.rejectEmailExtraction(id),
    'E-posta taslağı reddedildi.',
  );
  Future<void> startQuiz(String quizId) async {
    try {
      final attempt = await repository.startQuiz(quizId);
      activeQuizId = quizId;
      activeAttemptId = attempt['id'] as String;
      quizQuestions = await repository.loadQuizQuestions(
        quizId,
        activeAttemptId!,
      );
      notifyListeners();
    } on Object catch (error) {
      errorMessage = _friendly(error);
      notifyListeners();
    }
  }

  Future<void> submitQuiz(Map<String, String> answers) async {
    if (activeAttemptId == null || activeQuizId == null) return;
    await _mutation(
      () => repository.submitQuiz(activeAttemptId!, answers),
      'Test sunucuda puanlandı.',
    );
    quizQuestions = await repository.loadQuizQuestions(
      activeQuizId!,
      activeAttemptId!,
    );
    notifyListeners();
  }

  Future<void> reviewFlashcard(String id, int version, int quality) =>
      _mutation(
        () => repository.reviewFlashcard(id, version, quality),
        'Kartın SM-2 aralığı güncellendi.',
      );

  Future<void> askSources({
    required String question,
    required List<String> documentIds,
    String? courseId,
    String? conversationId,
  }) async {
    errorMessage = null;
    if (!await networkStatus.isOnline) {
      errorMessage = const OfflineMutationException().toString();
      notifyListeners();
      return;
    }
    try {
      ragResponse = await repository.askSources(
        question: question,
        documentIds: documentIds,
        courseId: courseId,
        conversationId: conversationId,
      );
      notice = ragResponse?['answerStatus'] == 'insufficient_sources'
          ? 'Bu bilgi seçili kaynaklarda bulunamadı.'
          : 'Kaynaklı yanıt oluşturuldu.';
      await load();
    } on Object catch (error) {
      errorMessage = _friendly(error);
    }
    notifyListeners();
  }

  void navigate(AppSection value, {String? entityId}) {
    section = value;
    selectedEntityId = entityId;
    notifyListeners();
  }

  void setTheme(ThemeMode value) {
    themeMode = value;
    notifyListeners();
  }

  Future<void> _startPush() async {
    await _push?.stop(revoke: false);
    _push = PushNotificationCoordinator(
      repository,
      pushSource,
      onDeepLink: handleDeepLink,
    );
    try {
      await _push!.start();
    } on Object {
      notice =
          'Push kaydı yapılamadı; uygulama diğer özelliklerle çalışmaya devam ediyor.';
    }
  }

  void handleDeepLink(NotificationDeepLink link) {
    navigate(switch (link.destination) {
      DeepLinkDestination.assignments => AppSection.assignments,
      DeepLinkDestination.exams => AppSection.exams,
      DeepLinkDestination.studyPlan => AppSection.studyPlan,
      DeepLinkDestination.notifications => AppSection.notifications,
      DeepLinkDestination.email => AppSection.email,
    }, entityId: link.entityId);
  }

  String _friendly(Object error) {
    final text = error.toString();
    if (text.contains('SocketException') || text.contains('ClientException')) {
      return 'Sunucuya ulaşılamadı. Son verileriniz varsa çevrimdışı gösterilir.';
    }
    return text.replaceFirst('Exception: ', '');
  }
}
