import 'package:flutter/material.dart';

import '../../domain/entities/ticket.dart';
import '../../../../core/theme/app_theme.dart';

/// Widget for displaying ticket priority as a badge
class TicketPriorityBadge extends StatelessWidget {
  final TicketPriority priority;
  final bool isLarge;

  const TicketPriorityBadge({
    super.key,
    required this.priority,
    this.isLarge = false,
  });

  @override
  Widget build(BuildContext context) {
    Color color;
    IconData icon;
    
    switch (priority) {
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
            priority.displayName,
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
