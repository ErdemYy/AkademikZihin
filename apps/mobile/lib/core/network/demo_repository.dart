import 'dart:typed_data';

import 'academic_repository.dart';

class DemoAcademicRepository implements AcademicRepository {
  String? _userId;
  final List<Map<String, dynamic>> _assignments = [];
  final List<Map<String, dynamic>> _exams = [];

  @override
  String? get accessToken => _userId == null ? null : 'mock-access-token';
  @override
  String? get currentUserId => _userId;

  @override
  Future<void> initialize() async {}

  @override
  Future<void> signIn(String email, String password) async {
    if (!email.contains('@') || password.length < 6) {
      throw Exception('E-posta veya şifre geçersiz.');
    }
    _userId = 'local-demo-user';
  }

  @override
  Future<void> signUp(String email, String password) => signIn(email, password);

  @override
  Future<void> signOut() async => _userId = null;

  @override
  Future<void> refreshSession() async {}

  @override
  Future<void> sendPasswordReset(String email) async {
    if (!email.contains('@')) throw Exception('Geçerli bir e-posta girin.');
  }

  @override
  Future<Map<String, dynamic>> loadAcademicData() async => {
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
    'analyticsSnapshot': {
      'periodStart': '2026-07-13',
      'periodEnd': '2026-07-19',
      'timezone': 'Europe/Istanbul',
      'metrics': {
        'actual_study_minutes': {'value': 180, 'unit': 'minutes'},
        'planned_study_minutes': {'value': 240, 'unit': 'minutes'},
        'assignment_completion_rate': {'value': 75, 'unit': 'percent'},
        'quiz_accuracy': {'value': 82, 'unit': 'percent'},
      },
      'courseMetrics': [
        {
          'courseId': 'course-1',
          'metricKey': 'course_study_minutes',
          'value': 180,
          'unit': 'minutes',
        },
      ],
    },
    'weeklyReports': [
      {
        'id': 'report-1',
        'week_start': '2026-07-13',
        'week_end': '2026-07-19',
        'narrative': 'Çalışma ritmin istikrarlı görünüyor.',
      },
    ],
    'weeklyReportMetrics': <Map<String, dynamic>>[],
    'academicGoals': [
      {
        'id': 'goal-1',
        'goal_type': 'weekly_study_minutes',
        'target_value': 240,
        'status': 'active',
      },
    ],
    'gpa': <String, dynamic>{},
    'courses': [
      {'id': 'course-1', 'name': 'Algoritmalar', 'code': 'BLG301'},
    ],
    'schedules': [
      {
        'id': 'schedule-1',
        'course_id': 'course-1',
        'day_of_week': DateTime.now().weekday % 7,
        'start_time': '10:00:00',
        'end_time': '11:30:00',
        'location': 'D-204',
      },
    ],
    'assignments': _assignments,
    'exams': _exams,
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
        'title': 'Algoritmalar tekrar',
        'status': 'planned',
        'scheduled_start': DateTime.now()
            .add(const Duration(hours: 2))
            .toIso8601String(),
      },
    ],
    'notifications': <Map<String, dynamic>>[],
    'emailMessages': [
      {
        'id': 'demo-email-message',
        'subject': 'BLG301 ödev duyurusu',
        'sender_address': 'teacher@example.test',
        'safe_excerpt': 'Ödev 18 Temmuz tarihinde teslim edilecek.',
      },
    ],
    'emailExtractions': [
      {
        'id': 'demo-email-extraction',
        'email_message_id': 'demo-email-message',
        'extraction_type': 'assignment',
        'status': 'awaiting_confirmation',
        'source_excerpt': 'Ödev 18 Temmuz tarihinde teslim edilecek.',
        'parsed_payload': {'title': 'BLG301 ödevi'},
      },
    ],
    'preferences': {
      'email_enabled': true,
      'push_enabled': true,
      'daily_summary_enabled': true,
      'evening_summary_enabled': true,
      'assignment_reminders_enabled': true,
      'exam_reminders_enabled': true,
    },
  };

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
    'id': 'demo-attempt',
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
    'conversationId': conversationId ?? 'demo-conversation',
    'answer': documentIds.isEmpty
        ? 'Bu bilgi seçili kaynaklarda bulunamadı.'
        : 'Seçili kaynaklara göre deterministik demo yanıtı.',
    'answerStatus': documentIds.isEmpty ? 'insufficient_sources' : 'answered',
    'citations': documentIds.isEmpty
        ? <Map<String, dynamic>>[]
        : [
            {
              'documentId': documentIds.first,
              'documentTitle': 'Demo belge',
              'chunkId': 'demo-chunk',
              'pageNumber': 1,
              'excerpt': 'Deterministik demo kaynak parçası.',
            },
          ],
  };

  @override
  Future<String> generateWeeklyReport() async => 'report-1';

  @override
  Future<void> confirmEmailExtraction(String id) async {}

  @override
  Future<void> rejectEmailExtraction(String id) async {}

  @override
  Future<void> saveAssignment(Map<String, dynamic> value) async {
    final id = value['id'] as String?;
    if (id == null) {
      _assignments.add({
        ...value,
        'id': 'assignment-${_assignments.length + 1}',
        'status': 'pending',
      });
    } else {
      final index = _assignments.indexWhere((item) => item['id'] == id);
      if (index >= 0) _assignments[index] = {..._assignments[index], ...value};
    }
  }

  @override
  Future<void> completeAssignment(String id) async {
    final index = _assignments.indexWhere((item) => item['id'] == id);
    if (index >= 0) {
      _assignments[index] = {..._assignments[index], 'status': 'completed'};
    }
  }

  @override
  Future<void> saveExam(Map<String, dynamic> value) async {
    final id = value['id'] as String?;
    if (id == null) {
      _exams.add({...value, 'id': 'exam-${_exams.length + 1}'});
    } else {
      final index = _exams.indexWhere((item) => item['id'] == id);
      if (index >= 0) _exams[index] = {..._exams[index], ...value};
    }
  }

  @override
  Future<void> approveStudyPlan(String id) async {}

  @override
  Future<void> updateNotificationPreferences(
    Map<String, dynamic> value,
  ) async {}

  @override
  Future<void> markNotificationRead(String id) async {}

  @override
  Future<String> registerPushToken(String token, String platform) async =>
      'mock-device-id';

  @override
  Future<void> revokePushDevice(String deviceId) async {}
}
