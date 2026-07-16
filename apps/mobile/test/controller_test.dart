import 'package:akademikzihin_mobile/app/app_controller.dart';
import 'package:akademikzihin_mobile/core/notifications/push_notifications.dart';
import 'package:akademikzihin_mobile/core/storage/read_cache.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fakes.dart';

void main() {
  test('auth girişi oturumu açar ve dashboard verisini yükler', () async {
    final repository = FakeRepository();
    final controller = testController(repository);
    await controller.initialize();
    await controller.signIn('ogrenci@example.com', 'password');
    expect(controller.authenticated, isTrue);
    expect(controller.rows('assignments'), hasLength(1));
  });

  test(
    'çevrimdışı okuma son başarılı cache verisini ve stale işaretini kullanır',
    () async {
      final repository = FakeRepository(userId: 'user-1');
      final cache = MemoryAcademicReadCache();
      await cache.write('user-1', academicSeed());
      final controller = testController(
        repository,
        online: false,
        cache: cache,
      );
      await controller.initialize();
      expect(controller.stale, isTrue);
      expect(controller.rows('courses').single['name'], 'Algoritmalar');
    },
  );

  test('çevrimdışı mutation sessizce başarılı olmaz', () async {
    final repository = FakeRepository(userId: 'user-1');
    final controller = testController(repository, online: false);
    await controller.initialize();
    await controller.completeAssignment('assignment-1');
    expect(repository.completions, 0);
    expect(controller.errorMessage, contains('Çevrimdışıyken'));
  });

  test(
    'FCM mock token kaydı ve yenilemesi sunucu registrarını çağırır',
    () async {
      final repository = FakeRepository(userId: 'user-1');
      final source = MockPushTokenSource(value: 'initial-mock-fcm-token');
      final coordinator = PushNotificationCoordinator(
        repository,
        source,
        onDeepLink: (_) {},
      );
      await coordinator.start();
      source.refresh('refreshed-mock-fcm-token');
      await Future<void>.delayed(Duration.zero);
      expect(repository.pushRegistrations, 2);
      await coordinator.stop();
      expect(repository.revocations, 1);
    },
  );

  test('assignment, exam ve study task deep link doğru ekrana gider', () {
    final controller = testController(FakeRepository(userId: 'user-1'));
    controller.handleDeepLink(
      NotificationDeepLink.parse('akademikzihin://open?type=assignment&id=a1')!,
    );
    expect(controller.section, AppSection.assignments);
    expect(controller.selectedEntityId, 'a1');
    controller.handleDeepLink(
      NotificationDeepLink.parse('akademikzihin://open?type=exam&id=e1')!,
    );
    expect(controller.section, AppSection.exams);
    controller.handleDeepLink(
      NotificationDeepLink.parse('akademikzihin://open?type=study_task&id=s1')!,
    );
    expect(controller.section, AppSection.studyPlan);
    controller.handleDeepLink(
      NotificationDeepLink.parse(
        'akademikzihin://open?type=email_extraction&id=m1',
      )!,
    );
    expect(controller.section, AppSection.email);
  });

  test(
    'deep link allowlist kötü niyetli şema ve host değerlerini reddeder',
    () {
      expect(
        NotificationDeepLink.parse(
          'https://evil.example/open?type=assignment&id=a1',
        ),
        isNull,
      );
      expect(
        NotificationDeepLink.parse(
          'akademikzihin://evil?type=assignment&id=a1',
        ),
        isNull,
      );
      expect(
        NotificationDeepLink.parse('javascript://open?type=assignment&id=a1'),
        isNull,
      );
    },
  );

  test(
    'email extraction confirmation and rejection update mobile state',
    () async {
      final repository = FakeRepository(userId: 'user-1');
      final controller = testController(repository);
      await controller.initialize();
      await controller.confirmEmailExtraction('email-extraction-1');
      expect(controller.rows('emailExtractions').first['status'], 'confirmed');
      repository.data['emailExtractions'] = [
        {
          'id': 'email-extraction-1',
          'status': 'awaiting_confirmation',
          'parsed_payload': {'title': 'BLG301 ödevi'},
        },
      ];
      await controller.rejectEmailExtraction('email-extraction-1');
      expect(controller.rows('emailExtractions').first['status'], 'rejected');
    },
  );

  test(
    'kaynak tabanlı soru-cevap insufficient source durumunu açıkça taşır',
    () async {
      final controller = testController(FakeRepository(userId: 'user-1'));
      await controller.initialize();
      await controller.askSources(
        question: 'Kaynakta var mı?',
        documentIds: const [],
      );
      expect(controller.ragResponse?['answerStatus'], 'insufficient_sources');
      expect(controller.notice, contains('bulunamadı'));
    },
  );

  test(
    'haftalık rapor üretimi repository çağrısını yapar ve veriyi yeniler',
    () async {
      final repository = FakeRepository(userId: 'user-1');
      final controller = testController(repository);
      await controller.initialize();
      await controller.generateWeeklyReport();
      expect(repository.reportGenerations, 1);
      expect(controller.notice, contains('Haftalık rapor'));
    },
  );
}
