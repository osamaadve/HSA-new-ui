import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../widgets/tenant_selector.dart';
import '../../domain/entities/user.dart';
import '../../../tenant/presentation/bloc/tenant_bloc.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Page for tenant setup and organization selection
class TenantSetupPage extends StatefulWidget {
  const TenantSetupPage({super.key});

  @override
  State<TenantSetupPage> createState() => _TenantSetupPageState();
}

class _TenantSetupPageState extends State<TenantSetupPage> {
  String? _selectedTenant;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: BlocListener<TenantBloc, TenantState>(
        listener: (context, state) {
          if (state is TenantLoaded) {
            context.go('/login');
          } else if (state is TenantError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: AppTheme.errorColor,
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
            child: Padding(
              padding: const EdgeInsets.all(24.0),
              child: Column(
                children: [
                  const Spacer(),
                  
                  // Header
                  _buildHeader(),
                  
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
                      onPressed: _selectedTenant != null ? _continueTenant : null,
                      child: const Text('Continue to Login'),
                    ),
                  ),
                  
                  const SizedBox(height: 16),
                  
                  // Skip button (for demo purposes)
                  if (AppConfig.isDebugMode)
                    TextButton(
                      onPressed: () => context.go('/login'),
                      child: const Text('Skip (Demo Mode)'),
                    ),
                  
                  const Spacer(),
                  
                  // Help section
                  _buildHelpSection(),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// Build header section
  Widget _buildHeader() {
    return Column(
      children: [
        // App logo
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
            Icons.business,
            size: 60,
            color: Colors.white,
          ),
        ),
        
        const SizedBox(height: 32),
        
        Text(
          'Select Your Organization',
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.bold,
            color: Theme.of(context).primaryColor,
          ),
        ),
        
        const SizedBox(height: 8),
        
        Text(
          'Choose your organization to access your support portal',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Theme.of(context).textTheme.bodySmall?.color,
          ),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }

  /// Build help section
  Widget _buildHelpSection() {
    return Column(
      children: [
        Text(
          'Don\'t see your organization?',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        
        const SizedBox(height: 8),
        
        TextButton(
          onPressed: _showHelpDialog,
          child: const Text('Contact Administrator'),
        ),
      ],
    );
  }

  /// Continue with selected tenant
  void _continueTenant() {
    if (_selectedTenant != null) {
      // Create demo tenant object
      final tenant = Tenant(
        id: _selectedTenant!,
        name: _getTenantDisplayName(_selectedTenant!),
        domain: _selectedTenant!,
        primaryColor: Theme.of(context).primaryColor,
      );
      
      context.read<TenantBloc>().add(
        TenantSwitchRequested(tenant: tenant),
      );
    }
  }

  /// Get display name for tenant
  String _getTenantDisplayName(String domain) {
    switch (domain) {
      case 'acme-corp':
        return 'Acme Corporation';
      case 'tech-startup':
        return 'Tech Startup Inc';
      case 'healthcare-plus':
        return 'Healthcare Plus';
      default:
        return domain.replaceAll('-', ' ').split(' ').map(
          (word) => word[0].toUpperCase() + word.substring(1)
        ).join(' ');
    }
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
            const Text('If you can\'t find your organization:'),
            const SizedBox(height: 16),
            const Text('• Check with your system administrator'),
            const Text('• Verify the correct organization name'),
            const Text('• Contact our support team for assistance'),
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
