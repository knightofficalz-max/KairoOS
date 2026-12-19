import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'core/api_client.dart';
import 'screens/auth_screen.dart';
import 'screens/home_shell.dart';
import 'screens/onboarding_screen.dart';
import 'screens/splash_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const KairoOSApp());
}

class KairoOSApp extends StatefulWidget {
  const KairoOSApp({super.key});

  @override
  State<KairoOSApp> createState() => _KairoOSAppState();
}

class _KairoOSAppState extends State<KairoOSApp> {
  final KairoApiClient _api = KairoApiClient();
  ThemeMode _themeMode = ThemeMode.light;
  bool _loading = true;
  bool _showOnboarding = true;
  bool _authenticated = false;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final startedAt = DateTime.now();
    final prefs = await SharedPreferences.getInstance();
    final savedTheme = prefs.getString('kairoos_theme') ?? 'light';
    final seenOnboarding = prefs.getBool('kairoos_onboarding_seen') ?? false;
    final hasSession = await _api.hasSession();

    final elapsed = DateTime.now().difference(startedAt);
    const minSplash = Duration(milliseconds: 1400);
    if (elapsed < minSplash) {
      await Future<void>.delayed(minSplash - elapsed);
    }

    if (!mounted) return;
    setState(() {
      _themeMode = savedTheme == 'dark' ? ThemeMode.dark : ThemeMode.light;
      _showOnboarding = !seenOnboarding && !hasSession;
      _authenticated = hasSession;
      _loading = false;
    });
  }

  Future<void> _setThemeMode(ThemeMode mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('kairoos_theme', mode == ThemeMode.dark ? 'dark' : 'light');
    if (mounted) {
      setState(() => _themeMode = mode);
    }
  }

  Future<void> _completeOnboarding() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('kairoos_onboarding_seen', true);
    if (mounted) setState(() => _showOnboarding = false);
  }

  ThemeData _buildTheme(Brightness brightness) {
    final isDark = brightness == Brightness.dark;
    const primaryOrange = Color(0xFFFE3605);
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final surface = isDark ? const Color(0xFF181818) : const Color(0xFFFFFFFF);
    final elevated = isDark ? const Color(0xFF222222) : const Color(0xFFEAE8E6);
    final border = isDark ? const Color(0xFF2B2B2B) : const Color(0xFFE5E2DF);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final textMuted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6560);

    final base = ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: bg,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: primaryOrange,
        onPrimary: Colors.white,
        secondary: elevated,
        onSecondary: textPrimary,
        error: const Color(0xFFEF4444),
        onError: Colors.white,
        surface: surface,
        onSurface: textPrimary,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: bg,
        foregroundColor: textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        systemOverlayStyle: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: elevated,
        hintStyle: TextStyle(color: textMuted, fontSize: 14),
        labelStyle: TextStyle(color: textMuted, fontSize: 14),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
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
          borderSide: const BorderSide(color: primaryOrange, width: 1.5),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: isDark ? Colors.white : const Color(0xFF101010),
          foregroundColor: isDark ? const Color(0xFF101010) : Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 15),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: textPrimary,
          side: BorderSide(color: border),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: const Color(0xFF101010),
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 13),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      dividerTheme: DividerThemeData(color: border, thickness: 1),
    );

    return base.copyWith(
      textTheme: GoogleFonts.bricolageGrotesqueTextTheme(base.textTheme).apply(
        bodyColor: textPrimary,
        displayColor: textPrimary,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final Widget screen;
    if (_loading) {
      screen = SplashScreen(key: const ValueKey('splash'), themeMode: _themeMode);
    } else if (_authenticated) {
      screen = HomeShell(
        key: const ValueKey('home'),
        api: _api,
        themeMode: _themeMode,
        onThemeChanged: _setThemeMode,
        onLoggedOut: () => setState(() => _authenticated = false),
      );
    } else if (_showOnboarding) {
      screen = OnboardingScreen(
        key: const ValueKey('onboarding'),
        themeMode: _themeMode,
        onGetStarted: _completeOnboarding,
        onThemeChanged: _setThemeMode,
      );
    } else {
      screen = AuthScreen(
        key: const ValueKey('auth'),
        api: _api,
        themeMode: _themeMode,
        onAuthenticated: () => setState(() => _authenticated = true),
        onBackToWelcome: () => setState(() => _showOnboarding = true),
        onThemeChanged: _setThemeMode,
      );
    }

    return MaterialApp(
      title: 'KairoOS',
      debugShowCheckedModeBanner: false,
      themeMode: _themeMode,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      home: AnimatedSwitcher(
        duration: const Duration(milliseconds: 380),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        child: screen,
      ),
    );
  }
}
