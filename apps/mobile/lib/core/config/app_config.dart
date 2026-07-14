import '../constants/app_constants.dart';

abstract final class AppConfig {
  static const String environment = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );
  static const String timezone = AppConstants.defaultTimezone;
}
