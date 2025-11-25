import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/theme/app_theme.dart';

/// Onboarding page with introduction screens
class OnboardingPage extends StatefulWidget {
  const OnboardingPage({super.key});

  @override
  State<OnboardingPage> createState() => _OnboardingPageState();
}

class _OnboardingPageState extends State<OnboardingPage> {
  final PageController _pageController = PageController();
  int _currentPage = 0;

  final List<OnboardingScreen> _screens = [
    OnboardingScreen(
      title: 'Welcome to ${AppConfig.appName}',
      subtitle: 'Your complete support solution',
      description: 'Get help when you need it most with our comprehensive support platform designed to solve your problems quickly and efficiently.',
      imagePath: 'assets/images/onboarding_welcome.png',
      icon: Icons.support_agent,
    ),
    OnboardingScreen(
      title: 'Create & Track Tickets',
      subtitle: 'Seamless issue management',
      description: 'Easily create support tickets, track their progress in real-time, and get updates on resolution status.',
      imagePath: 'assets/images/onboarding_tickets.png',
      icon: Icons.confirmation_number,
    ),
    OnboardingScreen(
      title: 'Real-time Chat Support',
      subtitle: 'Instant communication',
      description: 'Chat directly with support agents, share files, and get immediate assistance for urgent issues.',
      imagePath: 'assets/images/onboarding_chat.png',
      icon: Icons.chat_bubble_outline,
    ),
    OnboardingScreen(
      title: 'AI-Powered Assistance',
      subtitle: 'Smart help at your fingertips',
      description: 'Get instant answers from our AI assistant or seamlessly escalate to human support when needed.',
      imagePath: 'assets/images/onboarding_ai.png',
      icon: Icons.psychology,
    ),
  ];

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Theme.of(context).primaryColor.withOpacity(0.1),
              Colors.white,
            ],
          ),
        ),
        child: SafeArea(
          child: Column(
            children: [
              // Skip button
              Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    TextButton(
                      onPressed: _skipOnboarding,
                      child: const Text('Skip'),
                    ),
                  ],
                ),
              ),

              // Page view
              Expanded(
                child: PageView.builder(
                  controller: _pageController,
                  onPageChanged: (index) {
                    setState(() {
                      _currentPage = index;
                    });
                  },
                  itemCount: _screens.length,
                  itemBuilder: (context, index) {
                    return _buildScreen(_screens[index]);
                  },
                ),
              ),

              // Bottom section
              Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  children: [
                    // Page indicators
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(
                        _screens.length,
                        (index) => _buildPageIndicator(index),
                      ),
                    ),
                    
                    const SizedBox(height: 32),
                    
                    // Action buttons
                    Row(
                      children: [
                        // Back button
                        if (_currentPage > 0)
                          Expanded(
                            child: OutlinedButton(
                              onPressed: _previousPage,
                              child: const Text('Back'),
                            ),
                          ),
                        
                        if (_currentPage > 0) const SizedBox(width: 16),
                        
                        // Next/Get Started button
                        Expanded(
                          flex: _currentPage > 0 ? 1 : 2,
                          child: ElevatedButton(
                            onPressed: _currentPage == _screens.length - 1
                                ? _completeOnboarding
                                : _nextPage,
                            child: Text(
                              _currentPage == _screens.length - 1
                                  ? 'Get Started'
                                  : 'Next',
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Build individual onboarding screen
  Widget _buildScreen(OnboardingScreen screen) {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          // Illustration placeholder
          Container(
            width: 280,
            height: 280,
            decoration: BoxDecoration(
              color: Theme.of(context).primaryColor.withOpacity(0.1),
              borderRadius: BorderRadius.circular(140),
            ),
            child: Icon(
              screen.icon,
              size: 120,
              color: Theme.of(context).primaryColor,
            ),
          ),
          
          const SizedBox(height: 48),
          
          // Title
          Text(
            screen.title,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.bold,
              color: Theme.of(context).primaryColor,
            ),
            textAlign: TextAlign.center,
          ),
          
          const SizedBox(height: 16),
          
          // Subtitle
          Text(
            screen.subtitle,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
            textAlign: TextAlign.center,
          ),
          
          const SizedBox(height: 24),
          
          // Description
          Text(
            screen.description,
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
              height: 1.6,
            ),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }

  /// Build page indicator dot
  Widget _buildPageIndicator(int index) {
    final isActive = index == _currentPage;
    
    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      margin: const EdgeInsets.symmetric(horizontal: 4),
      width: isActive ? 24 : 8,
      height: 8,
      decoration: BoxDecoration(
        color: isActive
            ? Theme.of(context).primaryColor
            : Theme.of(context).primaryColor.withOpacity(0.3),
        borderRadius: BorderRadius.circular(4),
      ),
    );
  }

  /// Navigate to next page
  void _nextPage() {
    if (_currentPage < _screens.length - 1) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  /// Navigate to previous page
  void _previousPage() {
    if (_currentPage > 0) {
      _pageController.previousPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  /// Skip onboarding
  void _skipOnboarding() {
    _goToTenantSetup();
  }

  /// Complete onboarding
  void _completeOnboarding() {
    _goToTenantSetup();
  }

  /// Navigate to tenant setup or login
  void _goToTenantSetup() {
    if (AppConfig.allowTenantSwitching) {
      context.go('/tenant-setup');
    } else {
      context.go('/login');
    }
  }
}

/// Data class for onboarding screen content
class OnboardingScreen {
  final String title;
  final String subtitle;
  final String description;
  final String imagePath;
  final IconData icon;

  OnboardingScreen({
    required this.title,
    required this.subtitle,
    required this.description,
    required this.imagePath,
    required this.icon,
  });
}
