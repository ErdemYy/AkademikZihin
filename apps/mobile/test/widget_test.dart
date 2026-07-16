import 'package:akademikzihin_mobile/app/app.dart';
import 'package:akademikzihin_mobile/app/app_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fakes.dart';

Future<AppController> pumpAuthenticated(
  WidgetTester tester,
  FakeRepository repository, {
  double textScale = 1,
}) async {
  final controller = testController(repository);
  await controller.initialize();
  await tester.pumpWidget(
    MediaQuery(
      data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
      child: AkademikZihinApp(controller: controller),
    ),
  );
  await tester.pumpAndSettle();
  return controller;
}

void main() {
  testWidgets('auth formu Türkçe giriş ve kayıt durumlarını sunar', (
    tester,
  ) async {
    final controller = testController(FakeRepository());
    await controller.initialize();
    await tester.pumpWidget(AkademikZihinApp(controller: controller));
    await tester.pumpAndSettle();
    expect(find.text('Akademik asistanına giriş yap'), findsOneWidget);
    await tester.tap(find.text('Yeni hesap oluştur'));
    await tester.pump();
    expect(find.text('Hesap oluştur'), findsOneWidget);
  });

  testWidgets('dashboard ders, ödev, sınav ve çalışma planını gösterir', (
    tester,
  ) async {
    await pumpAuthenticated(tester, FakeRepository(userId: 'user-1'));
    expect(find.text('Bugünkü dersler'), findsOneWidget);
    expect(find.text('Yaklaşan ödevler'), findsOneWidget);
    expect(find.text('Yaklaşan sınavlar'), findsOneWidget);
    expect(find.text('Onaylı çalışma planı'), findsOneWidget);
  });

  testWidgets('ödev formu doğrular ve kaydeder', (tester) async {
    final repository = FakeRepository(userId: 'user-1');
    final controller = await pumpAuthenticated(tester, repository);
    controller.navigate(AppSection.assignments);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('add-assignment')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('assignment-title')),
      'Yeni ödev',
    );
    await tester.tap(find.byKey(const Key('save-assignment')));
    await tester.pumpAndSettle();
    expect(repository.assignmentSaves, 1);
    expect(find.text('Yeni ödev'), findsOneWidget);
  });

  testWidgets('ödev hızlı tamamlama çalışır', (tester) async {
    final repository = FakeRepository(userId: 'user-1');
    final controller = await pumpAuthenticated(tester, repository);
    controller.navigate(AppSection.assignments);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('complete-assignment-1')));
    await tester.pumpAndSettle();
    expect(repository.completions, 1);
  });

  testWidgets('sınav formu kaydeder', (tester) async {
    final repository = FakeRepository(userId: 'user-1');
    final controller = await pumpAuthenticated(tester, repository);
    controller.navigate(AppSection.exams);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('add-exam')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('exam-title')), 'Bütünleme');
    await tester.tap(find.byKey(const Key('save-exam')));
    await tester.pumpAndSettle();
    expect(repository.examSaves, 1);
  });

  testWidgets('çalışma planı kullanıcı onayı ister ve onaylanır', (
    tester,
  ) async {
    final repository = FakeRepository(userId: 'user-1');
    final controller = await pumpAuthenticated(tester, repository);
    controller.navigate(AppSection.studyPlan);
    await tester.pumpAndSettle();
    expect(find.text('Planı onayla'), findsOneWidget);
    await tester.tap(find.byKey(const Key('approve-plan-1')));
    await tester.pumpAndSettle();
    expect(repository.approvals, 1);
  });

  testWidgets('empty ve hata durumları erişilebilir biçimde görünür', (
    tester,
  ) async {
    final seed = academicSeed()..['assignments'] = <Map<String, dynamic>>[];
    final repository = FakeRepository(userId: 'user-1', seed: seed);
    final controller = await pumpAuthenticated(tester, repository);
    controller.navigate(AppSection.assignments);
    await tester.pumpAndSettle();
    expect(find.text('Henüz ödev yok.'), findsOneWidget);
    controller.errorMessage = 'Test hatası';
    controller.notifyListeners();
    await tester.pump();
    expect(find.text('Test hatası'), findsOneWidget);
  });

  testWidgets('açık koyu sistem tema değişir', (tester) async {
    final controller = await pumpAuthenticated(
      tester,
      FakeRepository(userId: 'user-1'),
    );
    controller.setTheme(ThemeMode.dark);
    await tester.pump();
    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.themeMode, ThemeMode.dark);
  });

  testWidgets('büyük text scale taşma üretmeden temel ekranı gösterir', (
    tester,
  ) async {
    await pumpAuthenticated(
      tester,
      FakeRepository(userId: 'user-1'),
      textScale: 1.8,
    );
    expect(find.text('Bugünün akademik görünümü'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'kaynak soru-cevap ekranı belge seçer ve kaynaklı yanıtı gösterir',
    (tester) async {
      final seed = academicSeed()
        ..['documents'] = [
          {
            'id': 'document-1',
            'title': 'Algoritma notları',
            'status': 'ready',
            'page_count': 2,
          },
        ];
      final controller = await pumpAuthenticated(
        tester,
        FakeRepository(userId: 'user-1', seed: seed),
      );
      controller.navigate(AppSection.rag);
      await tester.pumpAndSettle();
      expect(find.text('Kaynaklara sor'), findsWidgets);
      await tester.tap(find.text('Algoritma notları'));
      await tester.enterText(find.byType(TextField), 'Dijkstra nasıl çalışır?');
      await tester.tap(find.text('Kaynaklarda ara'));
      await tester.pumpAndSettle();
      expect(find.text('Kaynaklı test yanıtı'), findsOneWidget);
    },
  );

  testWidgets(
    'analitik ekranı haftalık özet, ders süresi, hedef ve rapor gösterir',
    (tester) async {
      final controller = await pumpAuthenticated(
        tester,
        FakeRepository(userId: 'user-1'),
      );
      controller.navigate(AppSection.analytics);
      await tester.pumpAndSettle();
      expect(find.text('Haftalık özet'), findsOneWidget);
      expect(find.text('Gerçekleşen çalışma'), findsOneWidget);
      expect(find.text('Algoritmalar'), findsWidgets);
      expect(find.text('Hedefler'), findsOneWidget);
      expect(find.text('Rapor geçmişi ve detay'), findsOneWidget);
      expect(find.text('Haftalık test raporu.'), findsOneWidget);
    },
  );
}
