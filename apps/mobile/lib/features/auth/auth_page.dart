import 'package:flutter/material.dart';

import '../../app/app_controller.dart';

class AuthPage extends StatefulWidget {
  const AuthPage({super.key, required this.controller});
  final AppController controller;

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final email = TextEditingController();
  final password = TextEditingController();
  final formKey = GlobalKey<FormState>();
  bool register = false;

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Form(
              key: formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(
                    Icons.school_rounded,
                    size: 64,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'AkademikZihin',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  Text(
                    register
                        ? 'Hesap oluştur'
                        : 'Akademik asistanına giriş yap',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 24),
                  if (widget.controller.errorMessage case final error?)
                    _Message(text: error, error: true),
                  if (widget.controller.notice case final notice?)
                    _Message(text: notice),
                  TextFormField(
                    key: const Key('auth-email'),
                    controller: email,
                    autofillHints: const [AutofillHints.email],
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'E-posta',
                      prefixIcon: Icon(Icons.email_outlined),
                    ),
                    validator: (value) => value != null && value.contains('@')
                        ? null
                        : 'Geçerli bir e-posta girin.',
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const Key('auth-password'),
                    controller: password,
                    obscureText: true,
                    autofillHints: register
                        ? const [AutofillHints.newPassword]
                        : const [AutofillHints.password],
                    decoration: const InputDecoration(
                      labelText: 'Şifre',
                      prefixIcon: Icon(Icons.lock_outline),
                    ),
                    validator: (value) => (value?.length ?? 0) >= 6
                        ? null
                        : 'Şifre en az 6 karakter olmalı.',
                    onFieldSubmitted: (_) => _submit(),
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    key: const Key('auth-submit'),
                    onPressed: widget.controller.loading ? null : _submit,
                    child: Text(register ? 'Kayıt ol' : 'Giriş yap'),
                  ),
                  TextButton(
                    onPressed: () => setState(() => register = !register),
                    child: Text(
                      register ? 'Zaten hesabım var' : 'Yeni hesap oluştur',
                    ),
                  ),
                  if (!register)
                    TextButton(
                      onPressed: () =>
                          widget.controller.resetPassword(email.text),
                      child: const Text('Şifremi unuttum'),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );

  Future<void> _submit() async {
    if (!(formKey.currentState?.validate() ?? false)) return;
    if (register) {
      await widget.controller.signUp(email.text, password.text);
    } else {
      await widget.controller.signIn(email.text, password.text);
    }
  }
}

class _Message extends StatelessWidget {
  const _Message({required this.text, this.error = false});
  final String text;
  final bool error;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Card(
      color: error
          ? Theme.of(context).colorScheme.errorContainer
          : Theme.of(context).colorScheme.secondaryContainer,
      child: Padding(padding: const EdgeInsets.all(12), child: Text(text)),
    ),
  );
}
