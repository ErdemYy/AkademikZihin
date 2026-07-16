import 'dart:typed_data';

abstract interface class AcademicRepository {
  String? get currentUserId;
  String? get accessToken;

  Future<void> initialize();
  Future<void> signIn(String email, String password);
  Future<void> signUp(String email, String password);
  Future<void> signOut();
  Future<void> refreshSession();
  Future<void> sendPasswordReset(String email);
  Future<Map<String, dynamic>> loadAcademicData();
  Future<void> saveAssignment(Map<String, dynamic> value);
  Future<void> completeAssignment(String id);
  Future<void> saveExam(Map<String, dynamic> value);
  Future<void> approveStudyPlan(String id);
  Future<void> updateNotificationPreferences(Map<String, dynamic> value);
  Future<void> markNotificationRead(String id);
  Future<void> startFocusSession();
  Future<void> transitionFocusSession(String id, int version, String operation);
  Future<void> uploadDocument(String name, Uint8List bytes, {String? courseId});
  Future<void> retryDocument(String id);
  Future<Map<String, dynamic>> startQuiz(String id);
  Future<List<Map<String, dynamic>>> loadQuizQuestions(
    String quizId,
    String attemptId,
  );
  Future<void> submitQuiz(String attemptId, Map<String, String> answers);
  Future<void> reviewFlashcard(String id, int version, int quality);
  Future<Map<String, dynamic>> askSources({
    required String question,
    required List<String> documentIds,
    String? courseId,
    String? conversationId,
  });
  Future<String> generateWeeklyReport();
  Future<void> confirmEmailExtraction(String id);
  Future<void> rejectEmailExtraction(String id);
  Future<String> registerPushToken(String token, String platform);
  Future<void> revokePushDevice(String deviceId);
}

class OfflineMutationException implements Exception {
  const OfflineMutationException();
  @override
  String toString() =>
      'Çevrimdışıyken bu işlem yapılamaz. Bağlantınızı kontrol edin.';
}
