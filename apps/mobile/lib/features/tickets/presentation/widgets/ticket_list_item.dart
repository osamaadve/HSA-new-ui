import 'package:flutter/material.dart';
import 'package:timeago/timeago.dart' as timeago;

import '../../domain/entities/ticket.dart';
import '../../../../core/theme/app_theme.dart';

/// Widget for displaying a ticket in a list
class TicketListItem extends StatelessWidget {
  final Ticket ticket;
  final VoidCallback? onTap;
  final bool showCustomerInfo;
  final bool showAssigneeInfo;

  const TicketListItem({
    super.key,
    required this.ticket,
    this.onTap,
    this.showCustomerInfo = true,
    this.showAssigneeInfo = false,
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
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header row with ticket number and priority
              Row(
                children: [
                  // Ticket number
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: Theme.of(context).dividerColor),
                    ),
                    child: Text(
                      ticket.ticketNumber,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        fontFamily: 'monospace',
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  
                  const SizedBox(width: 8),
                  
                  // Priority badge
                  _buildPriorityBadge(context),
                  
                  const Spacer(),
                  
                  // Status badge
                  _buildStatusBadge(context),
                ],
              ),
              
              const SizedBox(height: 12),
              
              // Title
              Text(
                ticket.title,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
              
              // Description
              if (ticket.description != null && ticket.description!.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(
                  ticket.description!,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: Theme.of(context).textTheme.bodySmall?.color,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
              
              const SizedBox(height: 12),
              
              // Footer with metadata
              Row(
                children: [
                  // Category
                  if (ticket.categoryName != null) ...[
                    Icon(
                      Icons.category_outlined,
                      size: 14,
                      color: Colors.grey[600],
                    ),
                    const SizedBox(width: 4),
                    Text(
                      ticket.categoryName!,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(width: 16),
                  ],
                  
                  // Created time
                  Icon(
                    Icons.access_time,
                    size: 14,
                    color: Colors.grey[600],
                  ),
                  const SizedBox(width: 4),
                  Text(
                    timeago.format(ticket.createdAt),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  
                  const Spacer(),
                  
                  // SLA indicator
                  if (ticket.slaDeadline != null)
                    _buildSlaIndicator(context),
                ],
              ),
              
              // Customer/Assignee info
              if (showCustomerInfo || (showAssigneeInfo && ticket.isAssigned)) ...[
                const SizedBox(height: 8),
                _buildUserInfo(context),
              ],
              
              // Tags
              if (ticket.tags.isNotEmpty) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: ticket.tags.take(3).map((tag) => Chip(
                    label: Text(
                      tag,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    backgroundColor: Theme.of(context).colorScheme.surface,
                    side: BorderSide(color: Theme.of(context).dividerColor),
                  )).toList(),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  /// Build priority badge
  Widget _buildPriorityBadge(BuildContext context) {
    Color color;
    IconData icon;
    
    switch (ticket.priority) {
      case TicketPriority.low:
        color = AppTheme.successColor;
        icon = Icons.keyboard_arrow_down;
        break;
      case TicketPriority.medium:
        color = AppTheme.warningColor;
        icon = Icons.remove;
        break;
      case TicketPriority.high:
        color = Colors.orange;
        icon = Icons.keyboard_arrow_up;
        break;
      case TicketPriority.critical:
        color = AppTheme.errorColor;
        icon = Icons.priority_high;
        break;
    }
    
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 2),
          Text(
            ticket.priority.displayName,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  /// Build status badge
  Widget _buildStatusBadge(BuildContext context) {
    Color color;
    IconData icon;
    
    switch (ticket.status) {
      case TicketStatus.open:
        color = AppTheme.infoColor;
        icon = Icons.new_releases;
        break;
      case TicketStatus.inProgress:
        color = AppTheme.warningColor;
        icon = Icons.hourglass_empty;
        break;
      case TicketStatus.pending:
        color = Colors.orange;
        icon = Icons.pause_circle_outline;
        break;
      case TicketStatus.resolved:
        color = AppTheme.successColor;
        icon = Icons.check_circle;
        break;
      case TicketStatus.closed:
        color = Colors.grey;
        icon = Icons.archive;
        break;
    }
    
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 4),
          Text(
            ticket.status.displayName,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  /// Build SLA indicator
  Widget _buildSlaIndicator(BuildContext context) {
    final timeToDeadline = ticket.timeToSlaDeadline;
    if (timeToDeadline == null) return const SizedBox.shrink();
    
    final isOverdue = ticket.isOverdue;
    final isUrgent = timeToDeadline.inHours < 2;
    
    Color color;
    IconData icon;
    
    if (isOverdue) {
      color = AppTheme.errorColor;
      icon = Icons.warning;
    } else if (isUrgent) {
      color = AppTheme.warningColor;
      icon = Icons.schedule;
    } else {
      color = AppTheme.successColor;
      icon = Icons.schedule;
    }
    
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 2),
          Text(
            isOverdue 
                ? 'Overdue'
                : '${timeToDeadline.inHours}h ${timeToDeadline.inMinutes % 60}m',
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  /// Build user info section
  Widget _buildUserInfo(BuildContext context) {
    return Row(
      children: [
        // Customer info
        if (showCustomerInfo && ticket.customerName != null) ...[
          CircleAvatar(
            radius: 12,
            backgroundColor: Theme.of(context).colorScheme.primary,
            child: Text(
              ticket.customerName![0].toUpperCase(),
              style: TextStyle(
                fontSize: 10,
                color: Theme.of(context).colorScheme.onPrimary,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const SizedBox(width: 6),
          Expanded(
            child: Text(
              ticket.customerName!,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                fontWeight: FontWeight.w500,
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
        
        // Assignee info
        if (showAssigneeInfo && ticket.assigneeName != null) ...[
          if (showCustomerInfo) const SizedBox(width: 12),
          Icon(
            Icons.person_outline,
            size: 14,
            color: Colors.grey[600],
          ),
          const SizedBox(width: 4),
          Text(
            'Assigned to ${ticket.assigneeName}',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              fontStyle: FontStyle.italic,
            ),
          ),
        ],
      ],
    );
  }
}
