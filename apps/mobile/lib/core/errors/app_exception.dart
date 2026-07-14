class AppException implements Exception {
  const AppException(this.message, {this.code = 'APP_ERROR'});

  final String code;
  final String message;

  @override
  String toString() => 'AppException($code)';
}
