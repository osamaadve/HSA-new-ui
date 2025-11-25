import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../auth/domain/entities/user.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Profile page displaying user information and settings
class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Profile'),
        actions: [
          IconButton(
            onPressed: () => context.go('/profile/settings'),
            icon: const Icon(Icons.settings),
          ),
        ],
      ),
      
      body: BlocBuilder<AuthBloc, AuthState>(
        builder: (context, state) {
          if (state is! AuthAuthenticated) {
            return const Center(
              child: Text('Not authenticated'),
            );
          }
          
          final user = state.user;
          
          return SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                // Profile header
                _buildProfileHeader(context, user),
                
                const SizedBox(height: 32),
                
                // Profile sections
                _buildProfileSections(context, user),
                
                const SizedBox(height: 32),
                
                // Action buttons
                _buildActionButtons(context),
              ],
            ),
          );
        },
      ),
    );
  }

  /// Build profile header
  Widget _buildProfileHeader(BuildContext context, User user) {
    return Column(
      children: [
        // Avatar
        Stack(
          children: [
            CircleAvatar(
              radius: 60,
              backgroundColor: Theme.of(context).primaryColor,
              backgroundImage: user.avatarUrl != null 
                  ? NetworkImage(user.avatarUrl!) 
                  : null,
              child: user.avatarUrl == null
                  ? Text(
                      user.initials,
                      style: const TextStyle(
                        fontSize: 36,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    )
                  : null,
            ),
            
            Positioned(
              bottom: 0,
              right: 0,
              child: Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: Theme.of(context).primaryColor,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
                ),
                child: const Icon(
                  Icons.camera_alt,
                  size: 16,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
        
        const SizedBox(height: 16),
        
        // Name
        Text(
          user.displayName,
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        
        const SizedBox(height: 4),
        
        // Email
        Text(
          user.email,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Theme.of(context).textTheme.bodySmall?.color,
          ),
        ),
        
        const SizedBox(height: 8),
        
        // Role badge
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(
            color: _getRoleColor(user.role).withOpacity(0.1),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: _getRoleColor(user.role).withOpacity(0.3)),
          ),
          child: Text(
            user.role.displayName,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: _getRoleColor(user.role),
            ),
          ),
        ),
      ],
    );
  }

  /// Build profile sections
  Widget _buildProfileSections(BuildContext context, User user) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Personal Information
        _buildSection(
          context,
          title: 'Personal Information',
          children: [
            _buildInfoTile(
              context,
              icon: Icons.person,
              title: 'Full Name',
              subtitle: user.name ?? 'Not provided',
              onTap: () => _showEditDialog(context, 'name', user.name),
            ),
            _buildInfoTile(
              context,
              icon: Icons.email,
              title: 'Email Address',
              subtitle: user.email,
            ),
            _buildInfoTile(
              context,
              icon: Icons.phone,
              title: 'Phone Number',
              subtitle: user.phone ?? 'Not provided',
              onTap: () => _showEditDialog(context, 'phone', user.phone),
            ),
          ],
        ),
        
        const SizedBox(height: 24),
        
        // Account Information
        _buildSection(
          context,
          title: 'Account Information',
          children: [
            _buildInfoTile(
              context,
              icon: Icons.badge,
              title: 'Role',
              subtitle: user.role.displayName,
            ),
            _buildInfoTile(
              context,
              icon: Icons.verified_user,
              title: 'Account Status',
              subtitle: user.status.displayName,
              trailing: Icon(
                user.isActive ? Icons.check_circle : Icons.cancel,
                color: user.isActive ? AppTheme.successColor : AppTheme.errorColor,
                size: 20,
              ),
            ),
            _buildInfoTile(
              context,
              icon: Icons.access_time,
              title: 'Last Login',
              subtitle: user.lastLogin != null 
                  ? _formatDate(user.lastLogin!)
                  : 'Never',
            ),
            _buildInfoTile(
              context,
              icon: Icons.calendar_today,
              title: 'Member Since',
              subtitle: _formatDate(user.createdAt),
            ),
          ],
        ),
        
        const SizedBox(height: 24),
        
        // Support Statistics
        _buildSection(
          context,
          title: 'Support Statistics',
          children: [
            _buildStatTile(
              context,
              icon: Icons.support,
              title: 'Total Tickets',
              value: '12',
              color: Theme.of(context).primaryColor,
            ),
            _buildStatTile(
              context,
              icon: Icons.check_circle,
              title: 'Resolved',
              value: '8',
              color: AppTheme.successColor,
            ),
            _buildStatTile(
              context,
              icon: Icons.hourglass_empty,
              title: 'Active',
              value: '4',
              color: AppTheme.warningColor,
            ),
          ],
        ),
      ],
    );
  }

  /// Build section widget
  Widget _buildSection(
    BuildContext context, {
    required String title,
    required List<Widget> children,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: Theme.of(context).dividerColor),
          ),
          child: Column(children: children),
        ),
      ],
    );
  }

  /// Build info tile
  Widget _buildInfoTile(
    BuildContext context, {
    required IconData icon,
    required String title,
    required String subtitle,
    Widget? trailing,
    VoidCallback? onTap,
  }) {
    return ListTile(
      leading: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: Theme.of(context).primaryColor.withOpacity(0.1),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Icon(icon, size: 20, color: Theme.of(context).primaryColor),
      ),
      title: Text(title),
      subtitle: Text(subtitle),
      trailing: trailing ?? (onTap != null ? const Icon(Icons.edit) : null),
      onTap: onTap,
    );
  }

  /// Build stat tile
  Widget _buildStatTile(
    BuildContext context, {
    required IconData icon,
    required String title,
    required String value,
    required Color color,
  }) {
    return ListTile(
      leading: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: color.withOpacity(0.1),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Icon(icon, size: 20, color: color),
      ),
      title: Text(title),
      trailing: Text(
        value,
        style: Theme.of(context).textTheme.titleLarge?.copyWith(
          fontWeight: FontWeight.bold,
          color: color,
        ),
      ),
    );
  }

  /// Build action buttons
  Widget _buildActionButtons(BuildContext context) {
    return Column(
      children: [
        // Settings button
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: () => context.go('/profile/settings'),
            icon: const Icon(Icons.settings),
            label: const Text('Account Settings'),
          ),
        ),
        
        const SizedBox(height: 12),
        
        // Logout button
        SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: () => _showLogoutDialog(context),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.errorColor,
              foregroundColor: Colors.white,
            ),
            icon: const Icon(Icons.logout),
            label: const Text('Sign Out'),
          ),
        ),
      ],
    );
  }

  /// Get role color
  Color _getRoleColor(UserRole role) {
    switch (role) {
      case UserRole.admin:
        return AppTheme.errorColor;
      case UserRole.agent:
        return AppTheme.warningColor;
      case UserRole.customer:
        return AppTheme.infoColor;
    }
  }

  /// Format date
  String _formatDate(DateTime date) {
    return '${date.day}/${date.month}/${date.year}';
  }

  /// Show edit dialog
  void _showEditDialog(BuildContext context, String field, String? currentValue) {
    final controller = TextEditingController(text: currentValue);
    
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Edit ${field.toUpperCase()}'),
        content: TextField(
          controller: controller,
          decoration: InputDecoration(
            labelText: field.toUpperCase(),
            border: const OutlineInputBorder(),
          ),
          keyboardType: field == 'phone' ? TextInputType.phone : TextInputType.text,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
              // TODO: Update user profile
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Profile update not yet implemented')),
              );
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  /// Show logout dialog
  void _showLogoutDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign Out'),
        content: const Text('Are you sure you want to sign out?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
              context.read<AuthBloc>().add(AuthLogoutRequested());
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.errorColor,
              foregroundColor: Colors.white,
            ),
            child: const Text('Sign Out'),
          ),
        ],
      ),
    );
  }
}
