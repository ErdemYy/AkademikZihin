import 'dart:typed_data';

import 'package:akademikzihin_mobile/app/app_controller.dart';
import 'package:akademikzihin_mobile/core/network/academic_repository.dart';
import 'package:akademikzihin_mobile/core/notifications/push_notifications.dart';
import 'package:akademikzihin_mobile/core/storage/read_cache.dart';

class FakeRepository implements AcademicRepository {
  @override
  Future<void> startFocusSession() async {}

  @override
  Future<void> transitionFocusSession(
    String id,
    int version,
    String operation,
  ) async {}
  @override
  Future<void> uploadDocument(
    String name,
    Uint8List bytes, {
    String? courseId,
  }) async {}
  @override
  Future<void> retryDocument(String id) async {}
  @override
  Future<Map<String, dynamic>> startQuiz(String id) async => {
    'id': 'attempt-1',
  };
  @override
  Future<List<Map<String, dynamic>>> loadQuizQuestions(
    String quizId,
    String attemptId,
  ) async => [];
  @override
  Future<void> submitQuiz(
    String attemptId,
    Map<String, String> answers,
  ) async {}
  @override
  Future<void> reviewFlashcard(String id, int version, int quality) async {}
  @override
  Future<Map<String, dynamic>> askSources({
    required String question,
    required List<String> documentIds,
    String? courseId,
    String? conversationId,
  }) async => {
    'conversationId': conversationId ?? 'conversation-1',
    'answer': documentIds.isEmpty
        ? 'Bu bilgi seçili kaynaklarda bulunamadı.'
        : 'Kaynaklı test yanıtı',
    'answerStatus': documentIds.isEmpty ? 'insufficient_sources' : 'answered',
    'citations': <Map<String, dynamic>>[],
  };
  @override
  Future<String> generateWeeklyReport() async {
    reportGenerations++;
    return 'report-generated';
  }

  @override
  Future<void> confirmEmailExtraction(String id) async {
    final rows = (data['emailExtractions'] as List)
        .cast<Map<String, dynamic>>();
    data['emailExtractions'] = rows
        .map(
          (item) => item['id'] == id ? {...item, 'status': 'confirmed'} : item,
        )
        .toList();
  }

  @override
  Future<void> rejectEmailExtraction(String id) async {
    final rows = (data['emailExtractions'] as List)
        .cast<Map<String, dynamic>>();
    data['emailExtractions'] = rows
        .map(
          (item) => item['id'] == id ? {...item, 'status': 'rejected'} : item,
        )
        .toList();
  }

  FakeRepository({this.userId, Map<String, dynamic>? seed})
    : data = seed ?? academicSeed();
  String? userId;
  Map<String, dynamic> data;
  int assignmentSaves = 0;
  int examSaves = 0;
  int completions = 0;
  int approvals = 0;
  int pushRegistrations = 0;
  int revocations = 0;
  int reportGenerations = 0;
  bool failLoad = false;

  @override
  String? get accessToken => userId == null ? null : 'test-access-token';
  @override
  String? get currentUserId => userId;
  @override
  Future<void> initialize() async {}
  @override
  Future<void> signIn(String email, String password) async => userId = 'user-1';
  @override
  Future<void> signUp(String email, String password) async => userId = 'user-1';
  @override
  Future<void> signOut() async => userId = null;
  @override
  Future<void> refreshSession() async {}
  @override
  Future<void> sendPasswordReset(String email) async {}
  @override
  Future<Map<String, dynamic>> loadAcademicData() async {
    if (failLoad) throw Exception('network failed');
    return data;
  }

  @override
  Future<void> saveAssignment(Map<String, dynamic> value) async {
    assignmentSaves++;
    (data['assignments'] as List).add({...value, 'id': 'assignment-new'});
  }

  @override
  Future<void> completeAssignment(String id) async {
    completions++;
    final rows = (data['assignments'] as List).cast<Map<String, dynamic>>();
    final index = rows.indexWhere((item) => item['id'] == id);
    if (index >= 0) rows[index] = {...rows[index], 'status': 'completed'};
    data['assignments'] = rows;
  }

  @override
  Future<void> saveExam(Map<String, dynamic> value) async {
    examSaves++;
    (data['exams'] as List).add({...value, 'id': 'exam-new'});
  }

  @override
  Future<void> approveStudyPlan(String id) async => approvals++;
  @override
  Future<void> updateNotificationPreferences(
    Map<String, dynamic> value,
  ) async => data['preferences'] = value;
  @override
  Future<void> markNotificationRead(String id) async {}
  @override
  Future<String> registerPushToken(String token, String platform) async {
    pushRegistrations++;
    return '00000000-0000-4000-8000-000000000001';
  }

  @override
  Future<void> revokePushDevice(String deviceId) async => revocations++;
}

class FakeNetworkStatus implements NetworkStatus {
  FakeNetworkStatus(this.online);
  bool online;
  @override
  Future<bool> get isOnline async => online;
}

AppController testController(
  FakeRepository repository, {
  bool online = true,
  AcademicReadCache? cache,
  MockPushTokenSource? push,
}) => AppController(
  repository: repository,
  cache: cache ?? MemoryAcademicReadCache(),
  networkStatus: FakeNetworkStatus(online),
  pushSource: push ?? MockPushTokenSource(value: null),
);

Map<String, dynamic> academicSeed() => {
  'courses': [
    {'id': 'course-1', 'name': 'Algoritmalar', 'code': 'BLG301'},
  ],
  'schedules': [
    {
      'id': 'schedule-1',
      'course_id': 'course-1',
      'start_time': '10:00',
      'end_time': '11:00',
    },
  ],
  'assignments': [
    {
      'id': 'assignment-1',
      'title': 'Proje raporu',
      'status': 'pending',
      'priority': 'high',
    },
  ],
  'exams': [
    {
      'id': 'exam-1',
      'title': 'Final',
      'exam_type': 'final',
      'exam_at': '2026-08-01T09:00:00Z',
    },
  ],
  'plans': [
    {
      'id': 'plan-1',
      'status': 'awaiting_approval',
      'period_start': '2026-07-15',
    },
  ],
  'studyTasks': [
    {
      'id': 'task-1',
      'study_plan_id': 'plan-1',
      'title': 'Final tekrarı',
      'status': 'planned',
    },
  ],
  'notifications': <Map<String, dynamic>>[],
  'emailMessages': [
    {
      'id': 'email-message-1',
      'subject': 'BLG301 ödev duyurusu',
      'sender_address': 'teacher@example.test',
      'safe_excerpt': 'Ödev 18 Temmuz tarihinde teslim edilecek.',
    },
  ],
  'emailExtractions': [
    {
      'id': 'email-extraction-1',
      'email_message_id': 'email-message-1',
      'extraction_type': 'assignment',
      'status': 'awaiting_confirmation',
      'source_excerpt': 'Ödev 18 Temmuz tarihinde teslim edilecek.',
      'parsed_payload': {'title': 'BLG301 ödevi'},
    },
  ],
  'documents': <Map<String, dynamic>>[],
  'ragConversations': <Map<String, dynamic>>[],
  'ragMessages': <Map<String, dynamic>>[],
  'ragCitations': <Map<String, dynamic>>[],
  'analyticsSnapshot': {
    'periodStart': '2026-07-13',
    'periodEnd': '2026-07-19',
    'timezone': 'Europe/Istanbul',
    'metrics': {
      'actual_study_minutes': {'value': 120, 'unit': 'minutes'},
      'planned_study_minutes': {'value': 180, 'unit': 'minutes'},
      'assignment_completion_rate': {'value': 50, 'unit': 'percent'},
      'quiz_accuracy': {'value': 80, 'unit': 'percent'},
    },
    'courseMetrics': [
      {
        'courseId': 'course-1',
        'metricKey': 'course_study_minutes',
        'value': 120,
        'unit': 'minutes',
      },
    ],
  },
  'weeklyReports': [
    {
      'id': 'report-1',
      'week_start': '2026-07-13',
      'week_end': '2026-07-19',
      'narrative': 'Haftalık test raporu.',
    },
  ],
  'weeklyReportMetrics': <Map<String, dynamic>>[],
  'academicGoals': [
    {
      'id': 'goal-1',
      'goal_type': 'weekly_study_minutes',
      'target_value': 180,
      'status': 'active',
    },
  ],
  'preferences': {'email_enabled': true, 'push_enabled': true},
};
