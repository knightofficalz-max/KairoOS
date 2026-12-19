import 'package:flutter/material.dart';
import '../core/api_client.dart';

class AuthScreen extends StatefulWidget {
  final KairoApiClient api;
  final ThemeMode themeMode;
  final VoidCallback onAuthenticated;

  const AuthScreen({
    super.key,
    required this.api,
    required this.themeMode,
    required this.onAuthenticated,
  });

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _serverCtrl = TextEditingController();

  bool _isRegister = false;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    widget.api.getBaseUrl().then((url) {
      if (mounted) _serverCtrl.text = url;
    });
  }

  Future<void> _submit() async {
    setState(() {
      _error = null;
      _submitting = true;
    });
    try {
      if (_serverCtrl.text.trim().isNotEmpty) {
        await widget.api.setBaseUrl(_serverCtrl.text.trim());
      }
      final path = _isRegister ? '/auth/register' : '/auth/login';
      final body = <String, dynamic>{
        'email': _emailCtrl.text.trim(),
        'password': _passwordCtrl.text,
        'platform': 'android',
        'device_name': 'Android App',
      };
      if (_isRegister) {
        body['full_name'] = _nameCtrl.text.trim();
      }
      final res = await widget.api.request('POST', path, body: body, retryOn401: false)
          as Map<String, dynamic>;

      await widget.api.saveTokens(
        accessToken: res['access_token'] as String,
        refreshToken: res['refresh_token'] as String,
        workspaceId: (res['workspace'] as Map<String, dynamic>)['id'] as String,
      );
      widget.onAuthenticated();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (e) {
      setState(() => _error = 'Connection error: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final logo = widget.themeMode == ThemeMode.light
        ? 'assets/lightthemelogo.png'
        : 'assets/darkthemelogo.png';

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.asset(logo, width: 38, height: 38),
                      ),
                      const SizedBox(width: 12),
                      const Text(
                        'KairoOS',
                        style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Text('One Environment. Every Workflow.'),
                  const SizedBox(height: 24),
                  if (_error != null)
                    Container(
                      padding: const EdgeInsets.all(12),
                      margin: const EdgeInsets.only(bottom: 14),
                      decoration: BoxDecoration(
                        color: const Color(0x22EF4444),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: const Color(0x66EF4444)),
                      ),
                      child: Text(_error!),
                    ),
                  if (_isRegister) ...[
                    TextField(
                      controller: _nameCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Full name',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  TextField(
                    controller: _emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Email',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _passwordCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Password',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _serverCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Backend API Base URL',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    onPressed: _submitting ? null : _submit,
                    child: Text(_submitting
                        ? 'Connecting...'
                        : (_isRegister ? 'Create Workspace' : 'Log in')),
                  ),
                  TextButton(
                    onPressed: () => setState(() => _isRegister = !_isRegister),
                    child: Text(_isRegister
                        ? 'Already have an account? Log in'
                        : 'Create a new KairoOS account'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
