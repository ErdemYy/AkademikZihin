import 'package:flutter/material.dart';

import '../core/constants/app_constants.dart';
import '../features/home/home_page.dart';
import 'theme/app_theme.dart';

class AkademikZihinApp extends StatelessWidget {
  const AkademikZihinApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      darkTheme: AppTheme.dark,
      home: const HomePage(),
      locale: const Locale('tr', 'TR'),
      theme: AppTheme.light,
      themeMode: ThemeMode.system,
      title: AppConstants.appName,
    );
  }
}
