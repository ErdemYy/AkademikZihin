import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import '../core/constants/app_constants.dart';
import '../core/network/demo_repository.dart';
import '../core/notifications/push_notifications.dart';
import '../core/storage/read_cache.dart';
import '../features/auth/auth_page.dart';
import '../features/shell/app_shell.dart';
import 'app_controller.dart';
import 'theme/app_theme.dart';

class AkademikZihinApp extends StatefulWidget {
  const AkademikZihinApp({super.key, this.controller});
  final AppController? controller;

  @override
  State<AkademikZihinApp> createState() => _AkademikZihinAppState();
}

class _AkademikZihinAppState extends State<AkademikZihinApp> {
  late final AppController controller =
      widget.controller ??
      AppController(
        repository: DemoAcademicRepository(),
        cache: MemoryAcademicReadCache(),
        networkStatus: const AlwaysOnlineStatus(),
        pushSource: MockPushTokenSource(value: null),
      );

  @override
  void initState() {
    super.initState();
    if (widget.controller == null) controller.initialize();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) => MaterialApp(
        debugShowCheckedModeBanner: false,
        darkTheme: AppTheme.dark,
        home: controller.loading && !controller.authenticated
            ? const _StartupScreen()
            : controller.authenticated
            ? AppShell(controller: controller)
            : AuthPage(controller: controller),
        locale: const Locale('tr', 'TR'),
        localizationsDelegates: const [
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        supportedLocales: const [Locale('tr', 'TR')],
        theme: AppTheme.light,
        themeMode: controller.themeMode,
        title: AppConstants.appName,
      ),
    );
  }
}

class _StartupScreen extends StatelessWidget {
  const _StartupScreen();
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Semantics(
          label: 'Uygulama yükleniyor',
          child: const CircularProgressIndicator(),
        ),
      ),
    ),
  );
}
