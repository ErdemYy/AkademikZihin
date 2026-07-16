import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';
import 'academic_repository.dart';

class SupabaseAcademicRepository implements AcademicRepository {
  SupabaseAcademicRepository(this._client, {http.Client? httpClient})
    : _http = httpClient ?? http.Client();

  final SupabaseClient _client;
  final http.Client _http;
  String? _pushDeviceId;

  @override
  String? get accessToken => _client.auth.currentSession?.accessToken;
  @override
  String? get currentUserId => _client.auth.currentUser?.id;

  @override
  Future<void> initialize() async {
    if (_client.auth.currentSession != null) await refreshSession();
  }

  @override
  Future<void> signIn(String email, String password) async {
    await _client.auth.signInWithPassword(email: email, password: password);
  }

  @override
  Future<void> signUp(String email, String password) async {
    await _client.auth.signUp(email: email, password: password);
  }

  @override
  Future<void> signOut() => _client.auth.signOut();

  @override
  Future<void> refreshSession() => _client.auth.refreshSession().then((_) {});

  @override
  Future<void> sendPasswordReset(String email) =>
      _client.auth.resetPasswordForEmail(
        email,
        redirectTo: 'akademikzihin://open/reset-password',
      );

  List<Map<String, dynamic>> _rows(dynamic value) =>
      (value as List).cast<Map<String, dynamic>>();

  @override
  Future<Map<String, dynamic>> loadAcademicData() async {
    final results = await Future.wait<dynamic>([
      _client.from('courses').select().eq('is_active', true).order('name'),
      _client
          .from('course_schedules')
          .select()
          .order('day_of_week')
          .order('start_time'),
      _client.from('assignments').select().order('due_at'),
      _client.from('exams').select().order('exam_at'),
      _client
          .from('study_plans')
          .select()
          .order('created_at', ascending: false)
          .limit(5),
      _client.from('study_tasks').select().order('scheduled_start'),
      _client
          .from('notifications')
          .select()
          .order('created_at', ascending: false)
          .limit(50),
      _client.from('grade_components').select().order('occurred_on'),
      _client.from('attendance_summaries').select(),
      _client.from('documents').select().order('created_at', ascending: false),
      _client
          .from('document_summaries')
          .select()
          .order('created_at', ascending: false),
      _client.from('concepts').select().order('importance', ascending: false),
      _client.from('quizzes').select().order('created_at', ascending: false),
      _client.from('flashcards').select().order('due_at'),
      _client.from('learning_progress').select(),
      _client.rpc('gpa_snapshot'),
      _client.from('notification_preferences').select().single(),
      _client
          .from('study_sessions')
          .select()
          .order('started_at', ascending: false)
          .limit(50),
      _client
          .from('rag_conversations')
          .select()
          .order('updated_at', ascending: false)
          .limit(20),
      _client
          .from('rag_messages')
          .select()
          .order('created_at', ascending: false)
          .limit(100),
      _client
          .from('rag_message_citations')
          .select()
          .order('created_at', ascending: false)
          .limit(100),
      _client.rpc('analytics_snapshot', params: {'p_range': 'this_week'}),
      _client
          .from('weekly_reports')
          .select()
          .order('week_start', ascending: false)
          .limit(12),
      _client
          .from('weekly_report_metrics')
          .select()
          .order('created_at', ascending: false)
          .limit(250),
      _client
          .from('academic_goals')
          .select()
          .order('period_start', ascending: false),
      _client
          .from('email_messages')
          .select(
            'id,subject,sender_name,sender_address,received_at,safe_excerpt',
          )
          .order('received_at', ascending: false)
          .limit(50),
      _client
          .from('email_extractions')
          .select()
          .order('created_at', ascending: false)
          .limit(50),
    ]);
    return {
      'courses': _rows(results[0]),
      'schedules': _rows(results[1]),
      'assignments': _rows(results[2]),
      'exams': _rows(results[3]),
      'plans': _rows(results[4]),
      'studyTasks': _rows(results[5]),
      'notifications': _rows(results[6]),
      'gradeComponents': _rows(results[7]),
      'attendanceSummaries': _rows(results[8]),
      'documents': _rows(results[9]),
      'summaries': _rows(results[10]),
      'concepts': _rows(results[11]),
      'quizzes': _rows(results[12]),
      'flashcards': _rows(results[13]),
      'learningProgress': _rows(results[14]),
      'gpa': results[15] as Map<String, dynamic>,
      'preferences': results[16] as Map<String, dynamic>,
      'studySessions': _rows(results[17]),
      'ragConversations': _rows(results[18]),
      'ragMessages': _rows(results[19]),
      'ragCitations': _rows(results[20]),
      'analyticsSnapshot': (results[21] as Map).cast<String, dynamic>(),
      'weeklyReports': _rows(results[22]),
      'weeklyReportMetrics': _rows(results[23]),
      'academicGoals': _rows(results[24]),
      'emailMessages': _rows(results[25]),
      'emailExtractions': _rows(results[26]),
    };
  }

  @override
  Future<String> generateWeeklyReport() async {
    final result = await _client.rpc('generate_weekly_report');
    return result as String;
  }

  @override
  Future<void> confirmEmailExtraction(String id) => _client
      .rpc('confirm_email_extraction', params: {'p_extraction_id': id})
      .then((_) {});

  @override
  Future<void> rejectEmailExtraction(String id) => _client
      .rpc('reject_email_extraction', params: {'p_extraction_id': id})
      .then((_) {});

  @override
  Future<void> saveAssignment(Map<String, dynamic> value) async {
    final payload = Map<String, dynamic>.from(value)..remove('id');
    payload['source_type'] = 'manual';
    final id = value['id'] as String?;
    if (id == null) {
      await _client.from('assignments').insert(payload);
    } else {
      await _client.from('assignments').update(payload).eq('id', id);
    }
  }

  @override
  Future<void> completeAssignment(String id) => _client
      .from('assignments')
      .update({
        'status': 'completed',
        'progress_percent': 100,
        'completed_at': DateTime.now().toUtc().toIso8601String(),
      })
      .eq('id', id)
      .then((_) {});

  @override
  Future<void> saveExam(Map<String, dynamic> value) async {
    final payload = Map<String, dynamic>.from(value)..remove('id');
    final id = value['id'] as String?;
    if (id == null) {
      await _client.from('exams').insert(payload);
    } else {
      await _client.from('exams').update(payload).eq('id', id);
    }
  }

  @override
  Future<void> approveStudyPlan(String id) => _client
      .rpc('approve_own_study_plan', params: {'p_plan_id': id})
      .then((_) {});

  @override
  Future<void> updateNotificationPreferences(Map<String, dynamic> value) =>
      _client
          .from('notification_preferences')
          .update(value)
          .eq('user_id', currentUserId!)
          .then((_) {});

  @override
  Future<void> markNotificationRead(String id) => _client
      .rpc('mark_own_notification_read', params: {'p_notification_id': id})
      .then((_) {});

  @override
  Future<void> startFocusSession() => _client
      .rpc(
        'start_study_session',
        params: {
          'p_method': 'pomodoro_25_5',
          'p_focus_minutes': 25,
          'p_short_break_minutes': 5,
          'p_long_break_minutes': 15,
          'p_planned_cycles': 4,
          'p_idempotency_key':
              'mobile:${DateTime.now().microsecondsSinceEpoch}',
        },
      )
      .then((_) {});

  @override
  Future<void> transitionFocusSession(
    String id,
    int version,
    String operation,
  ) {
    final names = {
      'pause': 'pause_study_session',
      'resume': 'resume_study_session',
      'complete': 'complete_study_session',
    };
    final params = <String, dynamic>{
      'p_session_id': id,
      'p_expected_version': version,
      'p_idempotency_key':
          'mobile:$operation:${DateTime.now().microsecondsSinceEpoch}',
    };
    if (operation == 'complete') params['p_focus_rating'] = 3;
    return _client.rpc(names[operation]!, params: params).then((_) {});
  }

  @override
  Future<void> uploadDocument(
    String name,
    Uint8List bytes, {
    String? courseId,
  }) async {
    final token = accessToken;
    if (token == null) throw Exception('Belge yüklemek için oturum gerekli.');
    final extension = name.split('.').last.toLowerCase();
    const mime = {
      'pdf': 'application/pdf',
      'docx':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'pptx':
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'txt': 'text/plain',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
    };
    if (bytes.isEmpty ||
        bytes.length > 25 * 1024 * 1024 ||
        !mime.containsKey(extension)) {
      throw Exception('Belge türü veya boyutu desteklenmiyor.');
    }
    final request =
        http.MultipartRequest(
            'POST',
            Uri.parse('${AppConfig.apiBaseUrl}/api/documents'),
          )
          ..headers['authorization'] = 'Bearer $token'
          ..fields['title'] = name
          ..files.add(
            http.MultipartFile.fromBytes(
              'file',
              bytes,
              filename: name,
              contentType: MediaType.parse(mime[extension]!),
            ),
          );
    if (courseId != null) request.fields['course_id'] = courseId;
    final response = await _http.send(request);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('Belge güvenli sunucu doğrulamasından geçemedi.');
    }
  }

  @override
  Future<void> retryDocument(String id) => _client
      .rpc('retry_own_document', params: {'p_document_id': id})
      .then((_) {});

  @override
  Future<Map<String, dynamic>> startQuiz(String id) async =>
      (await _client.rpc(
            'start_quiz_attempt',
            params: {
              'p_quiz_id': id,
              'p_idempotency_key':
                  'mobile:${DateTime.now().microsecondsSinceEpoch}',
            },
          ))
          as Map<String, dynamic>;

  @override
  Future<List<Map<String, dynamic>>> loadQuizQuestions(
    String quizId,
    String attemptId,
  ) async => _rows(
    await _client.rpc(
      'get_quiz_questions',
      params: {'p_quiz_id': quizId, 'p_attempt_id': attemptId},
    ),
  );

  @override
  Future<void> submitQuiz(String attemptId, Map<String, String> answers) =>
      _client
          .rpc(
            'submit_quiz_attempt',
            params: {'p_attempt_id': attemptId, 'p_answers': answers},
          )
          .then((_) {});

  @override
  Future<void> reviewFlashcard(String id, int version, int quality) => _client
      .rpc(
        'review_flashcard',
        params: {
          'p_flashcard_id': id,
          'p_expected_version': version,
          'p_quality': quality,
          'p_idempotency_key':
              'mobile:${DateTime.now().microsecondsSinceEpoch}',
        },
      )
      .then((_) {});

  @override
  Future<Map<String, dynamic>> askSources({
    required String question,
    required List<String> documentIds,
    String? courseId,
    String? conversationId,
  }) async {
    final token = accessToken;
    if (token == null) {
      throw Exception('Kaynaklara soru sormak için oturum gerekli.');
    }
    final response = await _http.post(
      Uri.parse('${AppConfig.apiBaseUrl}/api/rag/ask'),
      headers: {
        'authorization': 'Bearer $token',
        'content-type': 'application/json',
      },
      body: jsonEncode({
        'question': question,
        'documentIds': documentIds,
        'courseId': courseId,
        'conversationId': conversationId,
        'searchMethod': 'hybrid',
      }),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('Kaynak tabanlı yanıt oluşturulamadı.');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> _pushRequest(
    String method,
    Map<String, dynamic> body,
  ) async {
    final token = accessToken;
    if (token == null) throw Exception('Push kaydı için aktif oturum gerekli.');
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/push-devices');
    final headers = {
      'authorization': 'Bearer $token',
      'content-type': 'application/json',
    };
    final response = method == 'POST'
        ? await _http.post(uri, headers: headers, body: jsonEncode(body))
        : await _http.delete(uri, headers: headers, body: jsonEncode(body));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('Push cihaz kaydı güvenli sunucu tarafından reddedildi.');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  @override
  Future<String> registerPushToken(String token, String platform) async {
    final result = await _pushRequest('POST', {
      'token': token,
      'platform': platform,
      'deviceLabel': 'AkademikZihin Flutter',
      'appVersion': '0.1.0',
    });
    return _pushDeviceId = result['deviceId'] as String;
  }

  @override
  Future<void> revokePushDevice(String deviceId) async {
    await _pushRequest('DELETE', {'deviceId': deviceId});
    if (_pushDeviceId == deviceId) _pushDeviceId = null;
  }
}
