import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../bloc/auth_bloc.dart';
import '../widgets/login_form.dart';
import '../widgets/tenant_selector.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Login page for user authentication
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final PageController _pageController = PageController();
  int _currentPage = 0;
  String? _selectedTenant;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthAuthenticated) {
            context.go('/home');
          } else if (state is AuthError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: AppTheme.errorColor,
                behavior: SnackBarBehavior.floating,
              ),
            );
          } else if (state is AuthSessionExpired) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Your session has expired. Please log in again.'),
                backgroundColor: AppTheme.warningColor,
                behavior: SnackBarBehavior.floating,
              ),
            );
          }
        },
        child: Container(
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
            child: PageView(
              controller: _pageController,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                // Tenant Selection Page
                if (AppConfig.allowTenantSwitching) _buildTenantSelectionPage(),
                
                // Login Form Page
                _buildLoginFormPage(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Build tenant selection page
  Widget _buildTenantSelectionPage() {
    return Padding(
      padding: const EdgeInsets.all(24.0),
      child: Column(
        children: [
          const Spacer(),
          
          // Logo and title
          _buildHeader(
            title: 'Select Your Organization',
            subtitle: 'Choose your organization to continue',
          ),
          
          const SizedBox(height: 48),
          
          // Tenant selector
          TenantSelector(
            onTenantSelected: (tenant) {
              setState(() {
                _selectedTenant = tenant;
              });
            },
          ),
          
          const SizedBox(height: 32),
          
          // Continue button
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: _selectedTenant != null ? _goToLoginForm : null,
              child: const Text('Continue'),
            ),
          ),
          
          const Spacer(),
          
          // Help text
          _buildHelpText(),
        ],
      ),
    );
  }

  /// Build login form page
  Widget _buildLoginFormPage() {
    return Padding(
      padding: const EdgeInsets.all(24.0),
      child: Column(
        children: [
          const Spacer(),
          
          // Logo and title
          _buildHeader(
            title: 'Welcome Back',
            subtitle: _selectedTenant != null 
                ? 'Sign in to $_selectedTenant'
                : 'Sign in to your account',
          ),
          
          const SizedBox(height: 48),
          
          // Login form
          LoginForm(
            tenantDomain: _selectedTenant,
            onBackPressed: AppConfig.allowTenantSwitching ? _goBackToTenantSelection : null,
          ),
          
          const Spacer(),
          
          // Help text
          _buildHelpText(),
        ],
      ),
    );
  }

  /// Build header with logo and titles
  Widget _buildHeader({
    required String title,
    required String subtitle,
  }) {
    return Column(
      children: [
        // App logo/icon
        Container(
          width: 120,
          height: 120,
          decoration: BoxDecoration(
            color: Theme.of(context).primaryColor,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: Theme.of(context).primaryColor.withOpacity(0.3),
                blurRadius: 20,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: const Icon(
            Icons.support_agent,
            size: 60,
            color: Colors.white,
          ),
        ),
        
        const SizedBox(height: 32),
        
        // App name
        Text(
          AppConfig.appName,
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.bold,
            color: Theme.of(context).primaryColor,
          ),
        ),
        
        const SizedBox(height: 8),
        
        // Page title
        Text(
          title,
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
        
        const SizedBox(height: 8),
        
        // Subtitle
        Text(
          subtitle,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Theme.of(context).textTheme.bodySmall?.color,
          ),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }

  /// Build help text at bottom
  Widget _buildHelpText() {
    return Column(
      children: [
        Text(
          'Need help?',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        
        const SizedBox(height: 8),
        
        TextButton(
          onPressed: _showHelpDialog,
          child: const Text('Contact Support'),
        ),
      ],
    );
  }

  /// Navigate to login form
  void _goToLoginForm() {
    setState(() {
      _currentPage = 1;
    });
    _pageController.nextPage(
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeInOut,
    );
  }

  /// Navigate back to tenant selection
  void _goBackToTenantSelection() {
    setState(() {
      _currentPage = 0;
    });
    _pageController.previousPage(
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeInOut,
    );
  }

  /// Show help dialog
  void _showHelpDialog() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Need Help?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('If you\'re having trouble logging in:'),
            const SizedBox(height: 16),
            const Text('• Make sure you\'re using the correct organization'),
            const Text('• Check your email and password'),
            const Text('• Contact your organization\'s administrator'),
            const SizedBox(height: 16),
            Row(
              children: [
                const Icon(Icons.email, size: 16),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    AppConfig.supportEmail,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              ],
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Got it'),
          ),
        ],
      ),
    );
  }
}
