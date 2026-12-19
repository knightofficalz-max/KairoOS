import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../core/api_client.dart';
import '../widgets/kairo_motion.dart';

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
  bool _obscurePassword = true;
  bool _showServerField = false;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    widget.api.getBaseUrl().then((url) {
      if (mounted) _serverCtrl.text = url;
    });
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _nameCtrl.dispose();
    _serverCtrl.dispose();
    super.dispose();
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
    final isDark = widget.themeMode == ThemeMode.dark;
    final surface = isDark ? const Color(0xFF181818) : const Color(0xFFFFFFFF);
    final elevated = isDark ? const Color(0xFF222222) : const Color(0xFFF4F0EC);
    final border = isDark ? const Color(0xFF2B2B2B) : const Color(0xFFE5E0DC);
    final textMuted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6560);
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';
    const accent = Color(0xFFFE3605);

    return Scaffold(
      body: Stack(
        children: [
          Positioned(
            top: -100,
            right: -80,
            child: IgnorePointer(
              child: Container(
                width: 260,
                height: 260,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      accent.withValues(alpha: isDark ? 0.14 : 0.08),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      StaggeredReveal(
                        index: 0,
                        child: Row(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              padding: const EdgeInsets.all(6),
                              decoration: BoxDecoration(
                                color: surface,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: border),
                                boxShadow: [
                                  BoxShadow(
                                    color: accent.withValues(alpha: isDark ? 0.18 : 0.09),
                                    blurRadius: 18,
                                  ),
                                ],
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(9),
                                child: Image.asset(logo, fit: BoxFit.contain),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const PulseDot(color: accent, size: 5),
                                    const SizedBox(width: 6),
                                    Text(
                                      'KAIROOS ACCESS',
                                      style: GoogleFonts.jetBrainsMono(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w600,
                                        letterSpacing: 1.8,
                                        color: accent,
                                      ),
                                    ),
                                  ],
                                ),
                                const Text(
                                  'KairoOS',
                                  style: TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: -0.6,
                                    height: 1.1,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      StaggeredReveal(
                        index: 1,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            AnimatedSwitcher(
                              duration: const Duration(milliseconds: 240),
                              child: Text(
                                _isRegister
                                    ? 'Create your\nworkspace.'
                                    : 'One Environment.\nEvery Workflow.',
                                key: ValueKey(_isRegister),
                                style: const TextStyle(
                                  fontSize: 32,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: -1.0,
                                  height: 1.08,
                                ),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _isRegister
                                  ? 'Provision your synced notes, projects, research, and encrypted AI vault.'
                                  : 'Sign in to continue across Web and Android with revision-safe sync.',
                              style: TextStyle(fontSize: 14, color: textMuted, height: 1.45),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      StaggeredReveal(
                        index: 2,
                        child: Card(
                          child: AnimatedSize(
                            duration: const Duration(milliseconds: 240),
                            curve: Curves.easeOutCubic,
                            alignment: Alignment.topCenter,
                            child: Padding(
                              padding: const EdgeInsets.all(20),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(4),
                                    decoration: BoxDecoration(
                                      color: elevated,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(color: border),
                                    ),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: _SegmentButton(
                                            label: 'Log in',
                                            active: !_isRegister,
                                            onTap: () => setState(() {
                                              _isRegister = false;
                                              _error = null;
                                            }),
                                          ),
                                        ),
                                        Expanded(
                                          child: _SegmentButton(
                                            label: 'Register',
                                            active: _isRegister,
                                            onTap: () => setState(() {
                                              _isRegister = true;
                                              _error = null;
                                            }),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(height: 18),
                                  if (_error != null)
                                    Container(
                                      padding: const EdgeInsets.all(12),
                                      margin: const EdgeInsets.only(bottom: 14),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFEF4444).withValues(alpha: 0.12),
                                        borderRadius: BorderRadius.circular(10),
                                        border: Border.all(
                                          color: const Color(0xFFEF4444).withValues(alpha: 0.45),
                                        ),
                                      ),
                                      child: Row(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          const Icon(Icons.error_outline,
                                              size: 18, color: Color(0xFFEF4444)),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Text(
                                              _error!,
                                              style: const TextStyle(fontSize: 13),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  if (_isRegister) ...[
                                    TextField(
                                      controller: _nameCtrl,
                                      textInputAction: TextInputAction.next,
                                      decoration: const InputDecoration(
                                        labelText: 'Full name',
                                        prefixIcon: Icon(Icons.person_outline, size: 20),
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                  ],
                                  TextField(
                                    controller: _emailCtrl,
                                    keyboardType: TextInputType.emailAddress,
                                    textInputAction: TextInputAction.next,
                                    decoration: const InputDecoration(
                                      labelText: 'Email',
                                      prefixIcon: Icon(Icons.mail_outline, size: 20),
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  TextField(
                                    controller: _passwordCtrl,
                                    obscureText: _obscurePassword,
                                    onSubmitted: (_) => _submitting ? null : _submit(),
                                    decoration: InputDecoration(
                                      labelText: 'Password',
                                      prefixIcon: const Icon(Icons.lock_outline, size: 20),
                                      suffixIcon: IconButton(
                                        tooltip: _obscurePassword ? 'Show password' : 'Hide password',
                                        icon: Icon(
                                          _obscurePassword
                                              ? Icons.visibility_outlined
                                              : Icons.visibility_off_outlined,
                                          size: 20,
                                        ),
                                        onPressed: () =>
                                            setState(() => _obscurePassword = !_obscurePassword),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  InkWell(
                                    borderRadius: BorderRadius.circular(8),
                                    onTap: () => setState(() => _showServerField = !_showServerField),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),
                                      child: Row(
                                        children: [
                                          Icon(Icons.dns_outlined, size: 16, color: textMuted),
                                          const SizedBox(width: 6),
                                          Expanded(
                                            child: Text(
                                              'Backend API endpoint',
                                              style: TextStyle(fontSize: 12, color: textMuted),
                                            ),
                                          ),
                                          Icon(
                                            _showServerField
                                                ? Icons.keyboard_arrow_up
                                                : Icons.keyboard_arrow_down,
                                            size: 18,
                                            color: textMuted,
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  if (_showServerField) ...[
                                    const SizedBox(height: 6),
                                    TextField(
                                      controller: _serverCtrl,
                                      style: GoogleFonts.jetBrainsMono(fontSize: 12),
                                      decoration: const InputDecoration(
                                        labelText: 'Backend API Base URL',
                                        hintText: 'https://your-api-domain/api/v1',
                                      ),
                                    ),
                                  ],
                                  const SizedBox(height: 18),
                                  FilledButton(
                                    onPressed: _submitting ? null : _submit,
                                    child: _submitting
                                        ? const SizedBox(
                                            height: 18,
                                            width: 18,
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: Colors.white,
                                            ),
                                          )
                                        : Row(
                                            mainAxisAlignment: MainAxisAlignment.center,
                                            children: [
                                              Text(_isRegister ? 'Create Workspace' : 'Continue to Workspace'),
                                              const SizedBox(width: 8),
                                              const Icon(Icons.arrow_forward, size: 18),
                                            ],
                                          ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      StaggeredReveal(
                        index: 3,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.verified_user_outlined, size: 14, color: textMuted),
                            const SizedBox(width: 6),
                            Text(
                              'Fernet-encrypted keys · Conflict-safe sync',
                              style: GoogleFonts.jetBrainsMono(fontSize: 11, color: textMuted),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SegmentButton extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;

  const _SegmentButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: active ? const Color(0xFFFE3605) : Colors.transparent,
          borderRadius: BorderRadius.circular(9),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: active ? Colors.white : Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.72),
          ),
        ),
      ),
    );
  }
}
