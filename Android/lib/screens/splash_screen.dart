import 'dart:ui';
import 'package:flutter/material.dart';

/// Exact reference Splash Screen: crisp canvas with sweeping diffused #FE3605 aura behind centered KairoOS logo.
class SplashScreen extends StatefulWidget {
  final ThemeMode themeMode;

  const SplashScreen({super.key, required this.themeMode});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _intro;
  late final AnimationController _auraBreath;
  late final Animation<double> _logoFade;
  late final Animation<double> _logoScale;

  @override
  void initState() {
    super.initState();
    _intro = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 950),
    )..forward();
    _auraBreath = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2400),
    )..repeat(reverse: true);

    _logoFade = CurvedAnimation(parent: _intro, curve: Curves.easeOutCubic);
    _logoScale = Tween<double>(begin: 0.86, end: 1.0).animate(
      CurvedAnimation(parent: _intro, curve: Curves.easeOutBack),
    );
  }

  @override
  void dispose() {
    _intro.dispose();
    _auraBreath.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';
    const accent = Color(0xFFFE3605);
    final size = MediaQuery.sizeOf(context);

    return Scaffold(
      backgroundColor: bg,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Diffused diagonal #FE3605 radial aura matching reference screen 1
          AnimatedBuilder(
            animation: _auraBreath,
            builder: (_, __) {
              final shift = _auraBreath.value * 18;
              return Positioned(
                right: -size.width * 0.24 + shift,
                top: size.height * 0.22 - shift,
                child: IgnorePointer(
                  child: ImageFiltered(
                    imageFilter: ImageFilter.blur(sigmaX: 65, sigmaY: 65),
                    child: Container(
                      width: size.width * 0.96,
                      height: size.height * 0.62,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: RadialGradient(
                          colors: [
                            accent.withValues(alpha: isDark ? 0.82 : 0.94),
                            const Color(0xFFFF6E3B).withValues(alpha: isDark ? 0.35 : 0.52),
                            Colors.transparent,
                          ],
                          stops: const [0.0, 0.55, 1.0],
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
          // Centered untouched official KairoOS mark
          Center(
            child: FadeTransition(
              opacity: _logoFade,
              child: ScaleTransition(
                scale: _logoScale,
                child: SizedBox(
                  width: 84,
                  height: 84,
                  child: Image.asset(logo, fit: BoxFit.contain),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
