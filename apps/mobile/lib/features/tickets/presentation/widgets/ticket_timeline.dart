import 'package:flutter/material.dart';
import 'package:timeago/timeago.dart' as timeago;

import '../../domain/entities/ticket.dart';

/// Widget for displaying ticket timeline/activity
class TicketTimeline extends StatelessWidget {
  final Ticket ticket;
  final List<dynamic> activities;

  const TicketTimeline({
    super.key,
    required this.ticket,
    required this.activities,
  });

  @override
  Widget build(BuildContext context) {
    final timelineItems = _generateTimelineItems();
    
    if (timelineItems.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.timeline,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No activity yet',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: Colors.grey[600],
              ),
            ),
          ],
        ),
      );
    }
    
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: timelineItems.length,
      itemBuilder: (context, index) {
        final item = timelineItems[index];
        final isLast = index == timelineItems.length - 1;
        
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Timeline indicator
            Column(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: item.color,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    item.icon,
                    color: Colors.white,
                    size: 16,
                  ),
                ),
                if (!isLast)
                  Container(
                    width: 2,
                    height: 40,
                    color: Colors.grey[300],
                  ),
              ],
            ),
            
            const SizedBox(width: 16),
            
            // Timeline content
            Expanded(
              child: Padding(
                padding: EdgeInsets.only(bottom: isLast ? 0 : 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.title,
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (item.description != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        item.description!,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      timeago.format(item.timestamp),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Colors.grey[600],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  /// Generate timeline items from ticket data
  List<TimelineItem> _generateTimelineItems() {
    final items = <TimelineItem>[];
    
    // Ticket created
    items.add(TimelineItem(
      title: 'Ticket Created',
      description: 'New support ticket has been created',
      timestamp: ticket.createdAt,
      icon: Icons.add_circle,
      color: Colors.blue,
    ));
    
    // Ticket assigned
    if (ticket.assignedAt != null && ticket.assigneeName != null) {
      items.add(TimelineItem(
        title: 'Ticket Assigned',
        description: 'Assigned to ${ticket.assigneeName}',
        timestamp: ticket.assignedAt!,
        icon: Icons.person_add,
        color: Colors.green,
      ));
    }
    
    // Status changes (demo data)
    if (ticket.status == TicketStatus.inProgress) {
      items.add(TimelineItem(
        title: 'Status Updated',
        description: 'Status changed to In Progress',
        timestamp: ticket.updatedAt,
        icon: Icons.play_arrow,
        color: Colors.orange,
      ));
    }
    
    // First response
    if (ticket.firstResponseAt != null) {
      items.add(TimelineItem(
        title: 'First Response',
        description: 'Support agent provided initial response',
        timestamp: ticket.firstResponseAt!,
        icon: Icons.reply,
        color: Colors.purple,
      ));
    }
    
    // Resolved
    if (ticket.resolvedAt != null) {
      items.add(TimelineItem(
        title: 'Ticket Resolved',
        description: 'Issue has been resolved',
        timestamp: ticket.resolvedAt!,
        icon: Icons.check_circle,
        color: Colors.green,
      ));
    }
    
    // Closed
    if (ticket.closedAt != null) {
      items.add(TimelineItem(
        title: 'Ticket Closed',
        description: 'Ticket has been closed',
        timestamp: ticket.closedAt!,
        icon: Icons.archive,
        color: Colors.grey,
      ));
    }
    
    // Sort by timestamp
    items.sort((a, b) => a.timestamp.compareTo(b.timestamp));
    
    return items;
  }
}

/// Data class for timeline items
class TimelineItem {
  final String title;
  final String? description;
  final DateTime timestamp;
  final IconData icon;
  final Color color;

  TimelineItem({
    required this.title,
    this.description,
    required this.timestamp,
    required this.icon,
    required this.color,
  });
}
