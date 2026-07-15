import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/app.dart';
import 'app/app_controller.dart';
import 'core/config/app_config.dart';
import 'core/network/demo_repository.dart';
import 'core/network/supabase_academic_repository.dart';
import 'core/notifications/push_notifications.dart';
import 'core/storage/read_cache.dart';
import 'core/storage/secure_session_storage.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final repository = AppConfig.hasSupabase
      ? await _supabaseRepository()
      : DemoAcademicRepository();
  final pushSource = AppConfig.enableFirebase
      ? (await FirebasePushTokenSource.create() ??
            MockPushTokenSource(value: null))
      : MockPushTokenSource(value: null);
  final controller = AppController(
    repository: repository,
    cache: PreferencesAcademicReadCache(SharedPreferencesAsync()),
    networkStatus: ConnectivityNetworkStatus(),
    pushSource: pushSource,
  );
  runApp(AkademikZihinApp(controller: controller));
  await controller.initialize();
}

Future<SupabaseAcademicRepository> _supabaseRepository() async {
  await Supabase.initialize(
    url: AppConfig.supabaseUrl,
    publishableKey: AppConfig.supabaseAnonKey,
    authOptions: FlutterAuthClientOptions(localStorage: SecureSessionStorage()),
    debug: AppConfig.enableDebugLogs,
  );
  return SupabaseAcademicRepository(Supabase.instance.client);
}
