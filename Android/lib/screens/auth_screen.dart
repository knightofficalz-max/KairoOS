import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../core/api_client.dart';
import '../widgets/kairo_motion.dart';

/// Exact reference Welcome Back / Auth screen: top diffused orange aura fading to soft neutral with borderless pill inputs & black Continue pill.
class AuthScreen extends StatefulWidget {
  final KairoApiClient api;
  final ThemeMode themeMode;
  final VoidCallback onAuthenticated;
  final VoidCallback? onBackToWelcome;
  final Future<void> Function(ThemeMode)? onThemeChanged;

  const AuthScreen({
    super.key,
    required this.api,
    required this.themeMode,
    required this.onAuthenticated,
    this.onBackToWelcome,
    this.onThemeChanged,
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

  InputDecoration _pillDecoration({
    required String hint,
    required Color fill,
    required Color hintColor,
    Widget? suffix,
  }) {
    return InputDecoration(
      hintText: hint,
      hintStyle: TextStyle(color: hintColor, fontSize: 14),
      filled: true,
      fillColor: fill,
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide.none,
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide.none,
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: Color(0xFFFE3605), width: 1.5),
      ),
      suffixIcon: suffix,
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFF3F2F0);
    final fieldFill = isDark ? const Color(0xFF1D1D1D) : const Color(0xFFE2E2E2);
    final altPillBg = isDark ? const Color(0xFF1C1C1C) : const Color(0xFFFFFFFF);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final textMuted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6560);
    final ctaBg = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final ctaFg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    const accent = Color(0xFFFE3605);

    return Scaffold(
      backgroundColor: bg,
      body: Stack(
        children: [
          // Top diffused orange aura fading smoothly into background
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: 270,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      accent.withValues(alpha: isDark ? 0.58 : 0.84),
                      accent.withValues(alpha: isDark ? 0.22 : 0.34),
                      bg.withValues(alpha: 0),
                    ],
                    stops: const [0.0, 0.45, 1.0],
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(24, 10, 24, 28),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          IconButton(
                            onPressed: widget.onBackToWelcome,
                            icon: Icon(Icons.arrow_back, color: textPrimary),
                            tooltip: 'Back',
                          ),
                          if (widget.onThemeChanged != null)
                            TextButton(
                              onPressed: () => widget.onThemeChanged!(
                                isDark ? ThemeMode.light : ThemeMode.dark,
                              ),
                              child: Text(
                                isDark ? 'Light' : 'Dark',
                                style: TextStyle(
                                  color: textPrimary,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 13,
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 18),
                      StaggeredReveal(
                        index: 0,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            AnimatedSwitcher(
                              duration: const Duration(milliseconds: 220),
                              child: Text(
                                _isRegister ? 'Create\nWorkspace' : 'Welcome\nBack',
                                key: ValueKey(_isRegister),
                                style: TextStyle(
                                  fontSize: 40,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: -1.5,
                                  height: 1.02,
                                  color: textPrimary,
                                ),
                              ),
                            ),
                            const SizedBox(height: 10),
                            Text(
                              _isRegister
                                  ? 'Provision your synced KairoOS workspace'
                                  : "Let's get you into KairoOS",
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w500,
                                color: textPrimary.withValues(alpha: 0.78),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      if (_error != null)
                        Container(
                          padding: const EdgeInsets.all(12),
                          margin: const EdgeInsets.only(bottom: 14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEF4444).withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.error_outline,
                                  size: 18, color: Color(0xFFEF4444)),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(_error!, style: const TextStyle(fontSize: 13)),
                              ),
                            ],
                          ),
                        ),
                      StaggeredReveal(
                        index: 1,
                        child: AnimatedSize(
                          duration: const Duration(milliseconds: 220),
                          curve: Curves.easeOutCubic,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (_isRegister) ...[
                                TextField(
                                  controller: _nameCtrl,
                                  textInputAction: TextInputAction.next,
                                  decoration: _pillDecoration(
                                    hint: 'Full name',
                                    fill: fieldFill,
                                    hintColor: textMuted,
                                  ),
                                ),
                                const SizedBox(height: 10),
                              ],
                              TextField(
                                controller: _emailCtrl,
                                keyboardType: TextInputType.emailAddress,
                                textInputAction: TextInputAction.next,
                                decoration: _pillDecoration(
                                  hint: 'Enter your email',
                                  fill: fieldFill,
                                  hintColor: textMuted,
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextField(
                                controller: _passwordCtrl,
                                obscureText: _obscurePassword,
                                onSubmitted: (_) => _submitting ? null : _submit(),
                                decoration: _pillDecoration(
                                  hint: 'Password',
                                  fill: fieldFill,
                                  hintColor: textMuted,
                                  suffix: IconButton(
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_outlined
                                          : Icons.visibility_off_outlined,
                                      size: 18,
                                      color: textMuted,
                                    ),
                                    onPressed: () =>
                                        setState(() => _obscurePassword = !_obscurePassword),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 16),
                              PressScale(
                                onTap: _submitting ? null : _submit,
                                child: Container(
                                  height: 54,
                                  decoration: BoxDecoration(
                                    color: ctaBg,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  alignment: Alignment.center,
                                  child: _submitting
                                      ? SizedBox(
                                          width: 18,
                                          height: 18,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                            color: ctaFg,
                                          ),
                                        )
                                      : Text(
                                          _isRegister ? 'Create Account' : 'Continue',
                                          style: TextStyle(
                                            color: ctaFg,
                                            fontSize: 15,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      Center(
                        child: Text(
                          'or',
                          style: TextStyle(fontSize: 13, color: textMuted),
                        ),
                      ),
                      const SizedBox(height: 18),
                      StaggeredReveal(
                        index: 2,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            PressScale(
                              onTap: () => setState(() {
                                _isRegister = !_isRegister;
                                _error = null;
                              }),
                              child: Container(
                                height: 50,
                                decoration: BoxDecoration(
                                  color: altPillBg,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  _isRegister
                                      ? 'Already have an account? Log in'
                                      : 'Create a new KairoOS account',
                                  style: TextStyle(
                                    color: textPrimary,
                                    fontSize: 14,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 10),
                            PressScale(
                              onTap: () => setState(() => _showServerField = !_showServerField),
                              child: Container(
                                height: 48,
                                decoration: BoxDecoration(
                                  color: altPillBg,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                alignment: Alignment.center,
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(Icons.dns_outlined, size: 17, color: textPrimary),
                                    const SizedBox(width: 8),
                                    Text(
                                      _showServerField
                                          ? 'Hide Backend URL'
                                          : 'Configure Backend URL',
                                      style: TextStyle(
                                        color: textPrimary,
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            if (_showServerField) ...[
                              const SizedBox(height: 10),
                              TextField(
                                controller: _serverCtrl,
                                style: GoogleFonts.jetBrainsMono(fontSize: 12),
                                decoration: _pillDecoration(
                                  hint: 'https://kairoos-api.onrender.com/api/v1',
                                  fill: fieldFill,
                                  hintColor: textMuted,
                                ),
                              ),
                            ],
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
