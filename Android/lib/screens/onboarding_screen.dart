import 'package:flutter/material.dart';
import '../widgets/kairo_motion.dart';

/// Exact reference Welcome/Onboarding screen: full-bleed #FE3605 top aura melting into #FFFCFA with bottom black Get Started pill.
class OnboardingScreen extends StatelessWidget {
  final ThemeMode themeMode;
  final VoidCallback onGetStarted;
  final Future<void> Function(ThemeMode) onThemeChanged;

  const OnboardingScreen({
    super.key,
    required this.themeMode,
    required this.onGetStarted,
    required this.onThemeChanged,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final pillBg = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final pillFg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';
    const accent = Color(0xFFFE3605);

    return Scaffold(
      backgroundColor: bg,
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              accent,
              accent.withValues(alpha: 0.88),
              accent.withValues(alpha: 0.42),
              bg,
            ],
            stops: const [0.0, 0.34, 0.62, 0.86],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        SizedBox(
                          width: 28,
                          height: 28,
                          child: Image.asset(logo, fit: BoxFit.contain),
                        ),
                        const SizedBox(width: 8),
                        const Text(
                          'KairoOS',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF101010),
                            letterSpacing: -0.4,
                          ),
                        ),
                      ],
                    ),
                    IconButton(
                      tooltip: 'Toggle theme',
                      icon: Icon(
                        isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                        color: const Color(0xFF101010),
                      ),
                      onPressed: () => onThemeChanged(isDark ? ThemeMode.light : ThemeMode.dark),
                    ),
                  ],
                ),
                const Spacer(),
                StaggeredReveal(
                  index: 0,
                  child: Text(
                    'Achieve your goals',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: textPrimary,
                      letterSpacing: -0.1,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                StaggeredReveal(
                  index: 1,
                  child: Text(
                    'Simplify your\nworkflows. Master\nyour day',
                    style: TextStyle(
                      fontSize: 40,
                      fontWeight: FontWeight.w600,
                      letterSpacing: -1.6,
                      height: 1.03,
                      color: textPrimary,
                    ),
                  ),
                ),
                const SizedBox(height: 28),
                StaggeredReveal(
                  index: 2,
                  child: PressScale(
                    onTap: onGetStarted,
                    child: Container(
                      height: 56,
                      decoration: BoxDecoration(
                        color: pillBg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        'Get Started',
                        style: TextStyle(
                          color: pillFg,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
