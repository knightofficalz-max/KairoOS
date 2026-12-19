import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../widgets/kairo_motion.dart';

class SplashScreen extends StatefulWidget {
  final ThemeMode themeMode;

  const SplashScreen({super.key, required this.themeMode});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _intro;
  late final AnimationController _orbit;
  late final Animation<double> _logoFade;
  late final Animation<double> _logoScale;
  late final Animation<double> _textFade;
  late final Animation<Offset> _textSlide;
  late final Animation<double> _bar;

  @override
  void initState() {
    super.initState();
    _intro = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    );
    _orbit = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2800),
    )..repeat();

    _logoFade = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.0, 0.45, curve: Curves.easeOutCubic),
    );
    _logoScale = Tween<double>(begin: 0.78, end: 1.0).animate(
      CurvedAnimation(
        parent: _intro,
        curve: const Interval(0.0, 0.55, curve: Curves.easeOutBack),
      ),
    );
    _textFade = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.28, 0.75, curve: Curves.easeOutCubic),
    );
    _textSlide = Tween<Offset>(
      begin: const Offset(0, 16),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(
        parent: _intro,
        curve: const Interval(0.28, 0.78, curve: Curves.easeOutCubic),
      ),
    );
    _bar = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.22, 1.0, curve: Curves.easeInOutCubic),
    );

    _intro.forward();
  }

  @override
  void dispose() {
    _intro.dispose();
    _orbit.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final surface = isDark ? const Color(0xFF181818) : const Color(0xFFFFFFFF);
    final border = isDark ? const Color(0xFF2B2B2B) : const Color(0xFFE5E0DC);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final textMuted = isDark ? const Color(0xFF8C8C8C) : const Color(0xFF6B6560);
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';
    const accent = Color(0xFFFE3605);

    return Scaffold(
      backgroundColor: bg,
      body: Stack(
        children: [
          // Subtle ambient editorial radial glow
          Positioned(
            top: -110,
            right: -90,
            child: IgnorePointer(
              child: Container(
                width: 300,
                height: 300,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      accent.withValues(alpha: isDark ? 0.16 : 0.10),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            bottom: -120,
            left: -100,
            child: IgnorePointer(
              child: Container(
                width: 280,
                height: 280,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      accent.withValues(alpha: isDark ? 0.09 : 0.05),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            child: Stack(
              children: [
                Center(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 32),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        FadeTransition(
                          opacity: _logoFade,
                          child: ScaleTransition(
                            scale: _logoScale,
                            child: SizedBox(
                              width: 132,
                              height: 132,
                              child: Stack(
                                alignment: Alignment.center,
                                children: [
                                  AnimatedBuilder(
                                    animation: _orbit,
                                    builder: (_, __) => CustomPaint(
                                      size: const Size(132, 132),
                                      painter: OrbitRingPainter(
                                        progress: _orbit.value,
                                        accent: accent,
                                        track: border.withValues(alpha: 0.7),
                                      ),
                                    ),
                                  ),
                                  Container(
                                    width: 92,
                                    height: 92,
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: surface,
                                      borderRadius: BorderRadius.circular(24),
                                      border: Border.all(color: border, width: 1.2),
                                      boxShadow: [
                                        BoxShadow(
                                          color: accent.withValues(alpha: isDark ? 0.22 : 0.12),
                                          blurRadius: 34,
                                          spreadRadius: 1,
                                        ),
                                      ],
                                    ),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(14),
                                      child: Image.asset(logo, fit: BoxFit.contain),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 26),
                        AnimatedBuilder(
                          animation: _intro,
                          builder: (_, child) => Opacity(
                            opacity: _textFade.value,
                            child: Transform.translate(
                              offset: _textSlide.value,
                              child: child,
                            ),
                          ),
                          child: Column(
                            children: [
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const PulseDot(color: accent, size: 6),
                                  const SizedBox(width: 8),
                                  Text(
                                    'OPERATING ENVIRONMENT',
                                    style: GoogleFonts.jetBrainsMono(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w600,
                                      letterSpacing: 2.2,
                                      color: accent,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                'KairoOS',
                                style: TextStyle(
                                  fontSize: 40,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: -1.4,
                                  color: textPrimary,
                                  height: 1.04,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                'One Environment. Every Workflow.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 14,
                                  color: textMuted,
                                  letterSpacing: 0.1,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 36),
                        SizedBox(
                          width: 156,
                          child: AnimatedBuilder(
                            animation: _bar,
                            builder: (_, __) => ClipRRect(
                              borderRadius: BorderRadius.circular(99),
                              child: LinearProgressIndicator(
                                value: _bar.value,
                                minHeight: 3,
                                backgroundColor: border,
                                valueColor: const AlwaysStoppedAnimation<Color>(accent),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 24,
                  child: FadeTransition(
                    opacity: _textFade,
                    child: Text(
                      'Work · Research · Create · Think',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 11,
                        color: textMuted,
                        letterSpacing: 0.8,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
