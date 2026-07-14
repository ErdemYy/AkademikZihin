import 'package:akademikzihin_mobile/app/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('FAZ 1 ana ekranını ve sistem durumunu gösterir', (tester) async {
    await tester.pumpWidget(const AkademikZihinApp());

    expect(find.text('AkademikZihin'), findsOneWidget);
    expect(
      find.text('Yapay zekâ destekli kişisel üniversite asistanı'),
      findsOneWidget,
    );
    expect(find.text('Geliştirme ortamı hazır'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle_rounded), findsOneWidget);
  });

  testWidgets('sistem açık ve koyu tema tanımlar', (tester) async {
    await tester.pumpWidget(const AkademikZihinApp());

    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.theme, isNotNull);
    expect(app.darkTheme, isNotNull);
    expect(app.themeMode, ThemeMode.system);
  });
}
