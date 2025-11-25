import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../tickets/presentation/bloc/tickets_bloc.dart';
import '../../../tickets/domain/entities/ticket.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Home page with dashboard and quick actions
class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  @override
  void initState() {
    super.initState();
    // Load recent tickets
    context.read<TicketsBloc>().add(const TicketsLoadRequested());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Welcome back'),
            BlocBuilder<AuthBloc, AuthState>(
              builder: (context, state) {
                final user = state is AuthAuthenticated ? state.user : null;
                return Text(
                  user?.displayName ?? 'User',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: Theme.of(context).textTheme.bodySmall?.color,
                  ),
                );
              },
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: () => context.go('/profile'),
            icon: const Icon(Icons.account_circle_outlined),
          ),
        ],
      ),
      
      body: RefreshIndicator(
        onRefresh: _onRefresh,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Quick actions
              _buildQuickActions(),
              
              const SizedBox(height: 24),
              
              // Dashboard stats
              _buildDashboardStats(),
              
              const SizedBox(height: 24),
              
              // Recent tickets
              _buildRecentTickets(),
              
              const SizedBox(height: 24),
              
              // Support resources
              _buildSupportResources(),
            ],
          ),
        ),
      ),
    );
  }

  /// Build quick actions section
  Widget _buildQuickActions() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Quick Actions',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        
        const SizedBox(height: 16),
        
        Row(
          children: [
            Expanded(
              child: _QuickActionCard(
                title: 'Create Ticket',
                subtitle: 'Report an issue',
                icon: Icons.add_circle,
                color: Theme.of(context).primaryColor,
                onTap: () => context.go('/tickets/create'),
              ),
            ),
            
            const SizedBox(width: 12),
            
            Expanded(
              child: _QuickActionCard(
                title: 'View Tickets',
                subtitle: 'Check status',
                icon: Icons.support,
                color: AppTheme.successColor,
                onTap: () => context.go('/tickets'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  /// Build dashboard stats section
  Widget _buildDashboardStats() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Your Support Stats',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        
        const SizedBox(height: 16),
        
        BlocBuilder<TicketsBloc, TicketsState>(
          builder: (context, state) {
            final tickets = state is TicketsLoaded ? state.tickets : <Ticket>[];
            
            final openTickets = tickets.where((t) => t.status == TicketStatus.open).length;
            final inProgressTickets = tickets.where((t) => t.status == TicketStatus.inProgress).length;
            final resolvedTickets = tickets.where((t) => t.status == TicketStatus.resolved).length;
            
            return Row(
              children: [
                Expanded(
                  child: _StatCard(
                    title: 'Open',
                    value: openTickets.toString(),
                    color: AppTheme.infoColor,
                    icon: Icons.new_releases,
                  ),
                ),
                
                const SizedBox(width: 12),
                
                Expanded(
                  child: _StatCard(
                    title: 'In Progress',
                    value: inProgressTickets.toString(),
                    color: AppTheme.warningColor,
                    icon: Icons.hourglass_empty,
                  ),
                ),
                
                const SizedBox(width: 12),
                
                Expanded(
                  child: _StatCard(
                    title: 'Resolved',
                    value: resolvedTickets.toString(),
                    color: AppTheme.successColor,
                    icon: Icons.check_circle,
                  ),
                ),
              ],
            );
          },
        ),
      ],
    );
  }

  /// Build recent tickets section
  Widget _buildRecentTickets() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text(
              'Recent Tickets',
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            
            const Spacer(),
            
            TextButton(
              onPressed: () => context.go('/tickets'),
              child: const Text('View All'),
            ),
          ],
        ),
        
        const SizedBox(height: 16),
        
        BlocBuilder<TicketsBloc, TicketsState>(
          builder: (context, state) {
            if (state is TicketsLoading) {
              return const Center(child: CircularProgressIndicator());
            }
            
            final tickets = state is TicketsLoaded ? state.tickets : <Ticket>[];
            final recentTickets = tickets.take(3).toList();
            
            if (recentTickets.isEmpty) {
              return _buildEmptyTickets();
            }
            
            return Column(
              children: recentTickets.map((ticket) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _RecentTicketCard(
                  ticket: ticket,
                  onTap: () => context.go('/tickets/${ticket.id}'),
                ),
              )).toList(),
            );
          },
        ),
      ],
    );
  }

  /// Build empty tickets widget
  Widget _buildEmptyTickets() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
      child: Column(
        children: [
          Icon(
            Icons.support_outlined,
            size: 48,
            color: Colors.grey[400],
          ),
          const SizedBox(height: 16),
          Text(
            'No tickets yet',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          Text(
            'Create your first support ticket to get started',
            style: Theme.of(context).textTheme.bodySmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          ElevatedButton(
            onPressed: () => context.go('/tickets/create'),
            child: const Text('Create Ticket'),
          ),
        ],
      ),
    );
  }

  /// Build support resources section
  Widget _buildSupportResources() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Support Resources',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        
        const SizedBox(height: 16),
        
        _ResourceCard(
          title: 'Knowledge Base',
          subtitle: 'Find answers to common questions',
          icon: Icons.help_outline,
          onTap: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Knowledge Base coming soon')),
            );
          },
        ),
        
        const SizedBox(height: 12),
        
        _ResourceCard(
          title: 'Contact Support',
          subtitle: 'Get help from our team',
          icon: Icons.support_agent,
          onTap: () {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('Contact: ${AppConfig.supportEmail}')),
            );
          },
        ),
      ],
    );
  }

  /// Handle refresh
  Future<void> _onRefresh() async {
    context.read<TicketsBloc>().add(const TicketsRefreshRequested());
  }
}

/// Quick action card widget
class _QuickActionCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _QuickActionCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 2,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: color.withOpacity(0.1),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: color, size: 24),
              ),
              
              const SizedBox(height: 12),
              
              Text(
                title,
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
                textAlign: TextAlign.center,
              ),
              
              const SizedBox(height: 4),
              
              Text(
                subtitle,
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Stat card widget
class _StatCard extends StatelessWidget {
  final String title;
  final String value;
  final Color color;
  final IconData icon;

  const _StatCard({
    required this.title,
    required this.value,
    required this.color,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Column(
        children: [
          Icon(icon, color: color, size: 24),
          const SizedBox(height: 8),
          Text(
            value,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.bold,
              color: color,
            ),
          ),
          Text(
            title,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}

/// Recent ticket card widget
class _RecentTicketCard extends StatelessWidget {
  final Ticket ticket;
  final VoidCallback onTap;

  const _RecentTicketCard({
    required this.ticket,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: _getStatusColor().withOpacity(0.1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(
                  _getStatusIcon(),
                  color: _getStatusColor(),
                  size: 20,
                ),
              ),
              
              const SizedBox(width: 12),
              
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ticket.title,
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    
                    const SizedBox(height: 4),
                    
                    Text(
                      ticket.ticketNumber,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).primaryColor,
                        fontFamily: 'monospace',
                      ),
                    ),
                  ],
                ),
              ),
              
              Icon(
                Icons.chevron_right,
                color: Colors.grey[400],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Color _getStatusColor() {
    switch (ticket.status) {
      case TicketStatus.open:
        return AppTheme.infoColor;
      case TicketStatus.inProgress:
        return AppTheme.warningColor;
      case TicketStatus.resolved:
        return AppTheme.successColor;
      case TicketStatus.closed:
        return Colors.grey;
      case TicketStatus.pending:
        return Colors.orange;
    }
  }

  IconData _getStatusIcon() {
    switch (ticket.status) {
      case TicketStatus.open:
        return Icons.new_releases;
      case TicketStatus.inProgress:
        return Icons.hourglass_empty;
      case TicketStatus.resolved:
        return Icons.check_circle;
      case TicketStatus.closed:
        return Icons.archive;
      case TicketStatus.pending:
        return Icons.pause_circle_outline;
    }
  }
}

/// Resource card widget
class _ResourceCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  const _ResourceCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: Theme.of(context).primaryColor.withOpacity(0.1),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(
            icon,
            color: Theme.of(context).primaryColor,
          ),
        ),
        title: Text(title),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}
