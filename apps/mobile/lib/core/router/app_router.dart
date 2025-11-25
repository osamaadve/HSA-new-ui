import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../features/auth/presentation/bloc/auth_bloc.dart';
import '../../features/auth/presentation/pages/login_page.dart';
import '../../features/auth/presentation/pages/tenant_setup_page.dart';
import '../../features/onboarding/presentation/pages/onboarding_page.dart';
import '../../features/home/presentation/pages/home_page.dart';
import '../../features/tickets/presentation/pages/tickets_page.dart';
import '../../features/tickets/presentation/pages/ticket_detail_page.dart';
import '../../features/tickets/presentation/pages/create_ticket_page.dart';
import '../../features/profile/presentation/pages/profile_page.dart';
import '../../features/profile/presentation/pages/settings_page.dart';
import '../../features/chat/presentation/pages/chat_page.dart';
import '../../core/config/app_config.dart';

/// Application router configuration using GoRouter
class AppRouter {
  static final GlobalKey<NavigatorState> _rootNavigatorKey = GlobalKey<NavigatorState>();
  static final GlobalKey<NavigatorState> _shellNavigatorKey = GlobalKey<NavigatorState>();

  static GoRouter get router => _router;

  static final GoRouter _router = GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: AppConfig.skipOnboarding ? '/home' : '/onboarding',
    debugLogDiagnostics: AppConfig.isDebugMode,
    redirect: _redirect,
    routes: [
      // Onboarding route
      GoRoute(
        path: '/onboarding',
        name: 'onboarding',
        builder: (context, state) => const OnboardingPage(),
      ),

      // Auth routes
      GoRoute(
        path: '/tenant-setup',
        name: 'tenant-setup',
        builder: (context, state) => const TenantSetupPage(),
      ),
      GoRoute(
        path: '/login',
        name: 'login',
        builder: (context, state) => const LoginPage(),
      ),

      // Main shell with bottom navigation
      ShellRoute(
        navigatorKey: _shellNavigatorKey,
        builder: (context, state, child) {
          return MainShell(child: child);
        },
        routes: [
          // Home tab
          GoRoute(
            path: '/home',
            name: 'home',
            builder: (context, state) => const HomePage(),
          ),

          // Tickets tab
          GoRoute(
            path: '/tickets',
            name: 'tickets',
            builder: (context, state) => const TicketsPage(),
            routes: [
              GoRoute(
                path: '/create',
                name: 'create-ticket',
                builder: (context, state) => const CreateTicketPage(),
              ),
              GoRoute(
                path: '/:ticketId',
                name: 'ticket-detail',
                builder: (context, state) => TicketDetailPage(
                  ticketId: state.pathParameters['ticketId']!,
                ),
                routes: [
                  GoRoute(
                    path: '/chat',
                    name: 'ticket-chat',
                    builder: (context, state) => ChatPage(
                      ticketId: state.pathParameters['ticketId']!,
                    ),
                  ),
                ],
              ),
            ],
          ),

          // Profile tab
          GoRoute(
            path: '/profile',
            name: 'profile',
            builder: (context, state) => const ProfilePage(),
            routes: [
              GoRoute(
                path: '/settings',
                name: 'settings',
                builder: (context, state) => const SettingsPage(),
              ),
            ],
          ),
        ],
      ),
    ],
    errorBuilder: (context, state) => ErrorPage(error: state.error),
  );

  /// Handles route redirection based on authentication and onboarding state
  static String? _redirect(BuildContext context, GoRouterState state) {
    // Skip redirection in debug mode if configured
    if (AppConfig.skipOnboarding && AppConfig.isDebugMode) {
      return null;
    }

    final authState = context.read<AuthBloc>().state;
    final currentPath = state.uri.path;

    // Handle onboarding flow
    if (authState is AuthInitial && currentPath != '/onboarding') {
      return '/onboarding';
    }

    // Handle tenant setup
    if (authState is AuthTenantRequired && currentPath != '/tenant-setup') {
      return '/tenant-setup';
    }

    // Handle authentication
    if (authState is AuthUnauthenticated && 
        !_isPublicRoute(currentPath)) {
      return '/login';
    }

    // Redirect authenticated users away from auth pages
    if (authState is AuthAuthenticated) {
      if (_isAuthRoute(currentPath)) {
        return '/home';
      }
    }

    return null;
  }

  /// Checks if the route is publicly accessible
  static bool _isPublicRoute(String path) {
    final publicRoutes = [
      '/onboarding',
      '/tenant-setup',
      '/login',
    ];
    return publicRoutes.contains(path);
  }

  /// Checks if the route is an authentication route
  static bool _isAuthRoute(String path) {
    final authRoutes = [
      '/onboarding',
      '/tenant-setup', 
      '/login',
    ];
    return authRoutes.contains(path);
  }

  /// Navigation helper methods
  static void goToHome(BuildContext context) {
    context.go('/home');
  }

  static void goToTickets(BuildContext context) {
    context.go('/tickets');
  }

  static void goToTicketDetail(BuildContext context, String ticketId) {
    context.go('/tickets/$ticketId');
  }

  static void goToCreateTicket(BuildContext context) {
    context.go('/tickets/create');
  }

  static void goToProfile(BuildContext context) {
    context.go('/profile');
  }

  static void goToSettings(BuildContext context) {
    context.go('/profile/settings');
  }

  static void goToLogin(BuildContext context) {
    context.go('/login');
  }

  static void goToTenantSetup(BuildContext context) {
    context.go('/tenant-setup');
  }
}

/// Main shell widget with bottom navigation
class MainShell extends StatelessWidget {
  final Widget child;

  const MainShell({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: child,
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: _getCurrentIndex(context),
        onTap: (index) => _onTabTapped(context, index),
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home),
            label: 'Home',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.support_outlined),
            activeIcon: Icon(Icons.support),
            label: 'Tickets',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.person_outline),
            activeIcon: Icon(Icons.person),
            label: 'Profile',
          ),
        ],
      ),
    );
  }

  int _getCurrentIndex(BuildContext context) {
    final String location = GoRouterState.of(context).uri.path;
    if (location.startsWith('/tickets')) return 1;
    if (location.startsWith('/profile')) return 2;
    return 0; // Default to home
  }

  void _onTabTapped(BuildContext context, int index) {
    switch (index) {
      case 0:
        context.go('/home');
        break;
      case 1:
        context.go('/tickets');
        break;
      case 2:
        context.go('/profile');
        break;
    }
  }
}

/// Error page widget
class ErrorPage extends StatelessWidget {
  final Exception? error;

  const ErrorPage({super.key, this.error});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Error'),
      ),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.error_outline,
              size: 64,
              color: Colors.red,
            ),
            const SizedBox(height: 16),
            const Text(
              'Something went wrong',
              style: TextStyle(
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              error?.toString() ?? 'An unknown error occurred',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 16),
            ),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: () => context.go('/home'),
              child: const Text('Go to Home'),
            ),
          ],
        ),
      ),
    );
  }
}
