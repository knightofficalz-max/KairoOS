import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'core/api_client.dart';
import 'screens/auth_screen.dart';
import 'screens/home_shell.dart';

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
  ThemeMode _themeMode = ThemeMode.dark;
  bool _loading = true;
  bool _authenticated = false;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final prefs = await SharedPreferences.getInstance();
    final savedTheme = prefs.getString('kairoos_theme') ?? 'dark';
    final hasSession = await _api.hasSession();
    if (!mounted) return;
    setState(() {
      _themeMode = savedTheme == 'light' ? ThemeMode.light : ThemeMode.dark;
      _authenticated = hasSession;
      _loading = false;
    });
  }

  Future<void> _setThemeMode(ThemeMode mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('kairoos_theme', mode == ThemeMode.light ? 'light' : 'dark');
    if (mounted) {
      setState(() => _themeMode = mode);
    }
  }

  ThemeData _buildTheme(Brightness brightness) {
    final isDark = brightness == Brightness.dark;
    const primaryOrange = Color(0xFFFE3605);
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final surface = isDark ? const Color(0xFF181818) : const Color(0xFFFFFFFF);
    final elevated = isDark ? const Color(0xFF222222) : const Color(0xFFF4F0EC);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);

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
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(
            color: isDark ? const Color(0xFF2B2B2B) : const Color(0xFFE5E0DC),
          ),
        ),
      ),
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
    return MaterialApp(
      title: 'KairoOS',
      debugShowCheckedModeBanner: false,
      themeMode: _themeMode,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      home: _loading
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _authenticated
              ? HomeShell(
                  api: _api,
                  themeMode: _themeMode,
                  onThemeChanged: _setThemeMode,
                  onLoggedOut: () => setState(() => _authenticated = false),
                )
              : AuthScreen(
                  api: _api,
                  themeMode: _themeMode,
                  onAuthenticated: () => setState(() => _authenticated = true),
                ),
    );
  }
}
