import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;

import '../bloc/ticket_detail_bloc.dart';
import '../widgets/ticket_status_badge.dart';
import '../widgets/ticket_priority_badge.dart';
import '../widgets/ticket_timeline.dart';
import '../widgets/add_message_widget.dart';
import '../../domain/entities/ticket.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../../core/theme/app_theme.dart';

/// Page displaying detailed view of a ticket
class TicketDetailPage extends StatefulWidget {
  final String ticketId;

  const TicketDetailPage({
    super.key,
    required this.ticketId,
  });

  @override
  State<TicketDetailPage> createState() => _TicketDetailPageState();
}

class _TicketDetailPageState extends State<TicketDetailPage> with TickerProviderStateMixin {
  late TabController _tabController;
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    
    // Load ticket details
    context.read<TicketDetailBloc>().add(
      TicketDetailLoadRequested(ticketId: widget.ticketId),
    );
  }

  @override
  void dispose() {
    _tabController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<TicketDetailBloc, TicketDetailState>(
      listener: (context, state) {
        if (state is TicketDetailError) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.message),
              backgroundColor: AppTheme.errorColor,
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
      },
      builder: (context, state) {
        if (state is TicketDetailLoading) {
          return const Scaffold(
            body: Center(
              child: CircularProgressIndicator(),
            ),
          );
        }
        
        if (state is! TicketDetailLoaded) {
          return Scaffold(
            appBar: AppBar(title: const Text('Ticket Not Found')),
            body: const Center(
              child: Text('Ticket could not be loaded'),
            ),
          );
        }
        
        final ticket = state.ticket;
        final currentUser = context.read<AuthBloc>().currentUser;
        final canEdit = currentUser?.isCustomer != true || ticket.customerId == currentUser?.id;
        
        return Scaffold(
          appBar: AppBar(
            title: Text(ticket.ticketNumber),
            actions: [
              if (canEdit)
                IconButton(
                  onPressed: () => _showEditDialog(ticket),
                  icon: const Icon(Icons.edit),
                ),
              PopupMenuButton<String>(
                onSelected: (value) => _handleMenuAction(value, ticket),
                itemBuilder: (context) => [
                  const PopupMenuItem(
                    value: 'refresh',
                    child: Row(
                      children: [
                        Icon(Icons.refresh),
                        SizedBox(width: 8),
                        Text('Refresh'),
                      ],
                    ),
                  ),
                  const PopupMenuItem(
                    value: 'share',
                    child: Row(
                      children: [
                        Icon(Icons.share),
                        SizedBox(width: 8),
                        Text('Share'),
                      ],
                    ),
                  ),
                  if (canEdit)
                    const PopupMenuItem(
                      value: 'close',
                      child: Row(
                        children: [
                          Icon(Icons.close),
                          SizedBox(width: 8),
                          Text('Close Ticket'),
                        ],
                      ),
                    ),
                ],
              ),
            ],
            bottom: TabBar(
              controller: _tabController,
              tabs: const [
                Tab(text: 'Details', icon: Icon(Icons.info_outline)),
                Tab(text: 'Messages', icon: Icon(Icons.chat_bubble_outline)),
                Tab(text: 'Timeline', icon: Icon(Icons.timeline)),
              ],
            ),
          ),
          
          body: TabBarView(
            controller: _tabController,
            children: [
              // Details tab
              _buildDetailsTab(ticket),
              
              // Messages tab
              _buildMessagesTab(ticket, state.messages),
              
              // Timeline tab
              _buildTimelineTab(ticket, state.activities),
            ],
          ),
          
          floatingActionButton: _tabController.index == 1 ? FloatingActionButton(
            onPressed: () => _showAddMessageDialog(ticket),
            tooltip: 'Add Message',
            child: const Icon(Icons.add_comment),
          ) : null,
        );
      },
    );
  }

  /// Build details tab content
  Widget _buildDetailsTab(Ticket ticket) {
    return SingleChildScrollView(
      controller: _scrollController,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Status and priority row
          Row(
            children: [
              Expanded(child: TicketStatusBadge(status: ticket.status)),
              const SizedBox(width: 12),
              Expanded(child: TicketPriorityBadge(priority: ticket.priority)),
            ],
          ),
          
          const SizedBox(height: 24),
          
          // Title
          Text(
            'Title',
            style: Theme.of(context).textTheme.labelLarge,
          ),
          const SizedBox(height: 8),
          Text(
            ticket.title,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          
          const SizedBox(height: 24),
          
          // Description
          if (ticket.description != null && ticket.description!.isNotEmpty) ...[
            Text(
              'Description',
              style: Theme.of(context).textTheme.labelLarge,
            ),
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Theme.of(context).dividerColor),
              ),
              child: Text(
                ticket.description!,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  height: 1.6,
                ),
              ),
            ),
            const SizedBox(height: 24),
          ],
          
          // Metadata cards
          Row(
            children: [
              Expanded(
                child: _buildMetadataCard(
                  title: 'Category',
                  value: ticket.categoryName ?? 'Not specified',
                  icon: Icons.category_outlined,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _buildMetadataCard(
                  title: 'Source',
                  value: ticket.source.displayName,
                  icon: Icons.source,
                ),
              ),
            ],
          ),
          
          const SizedBox(height: 16),
          
          Row(
            children: [
              Expanded(
                child: _buildMetadataCard(
                  title: 'Created',
                  value: timeago.format(ticket.createdAt),
                  icon: Icons.access_time,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _buildMetadataCard(
                  title: 'Updated',
                  value: timeago.format(ticket.updatedAt),
                  icon: Icons.update,
                ),
              ),
            ],
          ),
          
          const SizedBox(height: 24),
          
          // Customer info
          _buildCustomerSection(ticket),
          
          const SizedBox(height: 24),
          
          // Assignee info
          if (ticket.isAssigned)
            _buildAssigneeSection(ticket),
          
          // SLA info
          if (ticket.slaDeadline != null) ...[
            const SizedBox(height: 24),
            _buildSlaSection(ticket),
          ],
          
          // Tags
          if (ticket.tags.isNotEmpty) ...[
            const SizedBox(height: 24),
            _buildTagsSection(ticket),
          ],
        ],
      ),
    );
  }

  /// Build messages tab content
  Widget _buildMessagesTab(Ticket ticket, List<dynamic> messages) {
    if (messages.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.chat_bubble_outline,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No messages yet',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: Colors.grey[600],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Start the conversation by adding a message',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Colors.grey[500],
              ),
            ),
          ],
        ),
      );
    }
    
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: messages.length,
      itemBuilder: (context, index) {
        // TODO: Implement message item widget
        return Card(
          child: ListTile(
            title: Text('Message ${index + 1}'),
            subtitle: Text('Message content here'),
          ),
        );
      },
    );
  }

  /// Build timeline tab content
  Widget _buildTimelineTab(Ticket ticket, List<dynamic> activities) {
    return TicketTimeline(
      ticket: ticket,
      activities: activities,
    );
  }

  /// Build metadata card
  Widget _buildMetadataCard({
    required String title,
    required String value,
    required IconData icon,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 16, color: Colors.grey[600]),
              const SizedBox(width: 6),
              Text(
                title,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Colors.grey[600],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  /// Build customer section
  Widget _buildCustomerSection(Ticket ticket) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Customer',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: Theme.of(context).dividerColor),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 24,
                backgroundColor: Theme.of(context).primaryColor,
                child: Text(
                  ticket.customerName?.substring(0, 1).toUpperCase() ?? 'C',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ticket.customerName ?? 'Unknown Customer',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (ticket.customerEmail != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        ticket.customerEmail!,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: Colors.grey[600],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  /// Build assignee section
  Widget _buildAssigneeSection(Ticket ticket) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Assigned Agent',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: Theme.of(context).dividerColor),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: AppTheme.successColor,
                child: Text(
                  ticket.assigneeName?.substring(0, 1).toUpperCase() ?? 'A',
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ticket.assigneeName ?? 'Unknown Agent',
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (ticket.assignedAt != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        'Assigned ${timeago.format(ticket.assignedAt!)}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Colors.grey[600],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  /// Build SLA section
  Widget _buildSlaSection(Ticket ticket) {
    final timeToDeadline = ticket.timeToSlaDeadline;
    final isOverdue = ticket.isOverdue;
    
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'SLA Status',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: isOverdue
                ? AppTheme.errorColor.withOpacity(0.1)
                : AppTheme.successColor.withOpacity(0.1),
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: isOverdue
                  ? AppTheme.errorColor.withOpacity(0.3)
                  : AppTheme.successColor.withOpacity(0.3),
            ),
          ),
          child: Row(
            children: [
              Icon(
                isOverdue ? Icons.warning : Icons.schedule,
                color: isOverdue ? AppTheme.errorColor : AppTheme.successColor,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isOverdue ? 'SLA Breached' : 'Within SLA',
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: isOverdue ? AppTheme.errorColor : AppTheme.successColor,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      isOverdue
                          ? 'Overdue by ${timeToDeadline?.abs().inHours}h ${(timeToDeadline?.abs().inMinutes ?? 0) % 60}m'
                          : 'Due in ${timeToDeadline?.inHours}h ${(timeToDeadline?.inMinutes ?? 0) % 60}m',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  /// Build tags section
  Widget _buildTagsSection(Ticket ticket) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Tags',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: ticket.tags.map((tag) => Chip(
            label: Text(tag),
            backgroundColor: Theme.of(context).colorScheme.surface,
            side: BorderSide(color: Theme.of(context).dividerColor),
          )).toList(),
        ),
      ],
    );
  }

  /// Show edit dialog
  void _showEditDialog(Ticket ticket) {
    // TODO: Implement edit functionality
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Edit functionality not yet implemented')),
    );
  }

  /// Show add message dialog
  void _showAddMessageDialog(Ticket ticket) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => AddMessageWidget(
        ticket: ticket,
        onMessageAdded: (message) {
          // Reload ticket details to show new message
          context.read<TicketDetailBloc>().add(
            TicketDetailLoadRequested(ticketId: widget.ticketId),
          );
        },
      ),
    );
  }

  /// Handle menu actions
  void _handleMenuAction(String action, Ticket ticket) {
    switch (action) {
      case 'refresh':
        context.read<TicketDetailBloc>().add(
          TicketDetailLoadRequested(ticketId: widget.ticketId),
        );
        break;
      case 'share':
        // TODO: Implement share functionality
        break;
      case 'close':
        _showCloseTicketDialog(ticket);
        break;
    }
  }

  /// Show close ticket dialog
  void _showCloseTicketDialog(Ticket ticket) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Close Ticket'),
        content: Text('Are you sure you want to close ticket ${ticket.ticketNumber}?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
              context.read<TicketDetailBloc>().add(
                TicketDetailUpdateRequested(
                  ticketId: ticket.id,
                  status: TicketStatus.closed,
                ),
              );
            },
            child: const Text('Close Ticket'),
          ),
        ],
      ),
    );
  }
}
