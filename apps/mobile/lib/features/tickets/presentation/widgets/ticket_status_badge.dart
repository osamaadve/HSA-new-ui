import 'package:flutter/material.dart';

import '../../domain/entities/ticket.dart';
import '../../../../core/theme/app_theme.dart';

/// Widget for displaying ticket status as a badge
class TicketStatusBadge extends StatelessWidget {
  final TicketStatus status;
  final bool isLarge;

  const TicketStatusBadge({
    super.key,
    required this.status,
    this.isLarge = false,
  });

  @override
  Widget build(BuildContext context) {
    Color color;
    IconData icon;
    
    switch (status) {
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
      padding: EdgeInsets.all(isLarge ? 16 : 12),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            icon, 
            color: color,
            size: isLarge ? 24 : 20,
          ),
          const SizedBox(width: 8),
          Text(
            status.displayName,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: color,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
