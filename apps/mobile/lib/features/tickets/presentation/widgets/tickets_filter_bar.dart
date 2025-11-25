import 'package:flutter/material.dart';

import '../../domain/entities/ticket.dart';

/// Filter bar widget for tickets
class TicketsFilterBar extends StatelessWidget {
  final TicketPriority? selectedPriority;
  final Function(TicketPriority?) onPriorityChanged;
  final VoidCallback onClearFilters;
  
  const TicketsFilterBar({
    super.key,
    required this.selectedPriority,
    required this.onPriorityChanged,
    required this.onClearFilters,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        children: [
          // Priority filter
          Expanded(
            child: DropdownButtonFormField<TicketPriority?>(
              value: selectedPriority,
              decoration: const InputDecoration(
                labelText: 'Priority',
                prefixIcon: Icon(Icons.filter_list),
                border: OutlineInputBorder(),
                isDense: true,
              ),
              items: [
                const DropdownMenuItem<TicketPriority?>(
                  value: null,
                  child: Text('All Priorities'),
                ),
                ...TicketPriority.values.map((priority) => 
                  DropdownMenuItem<TicketPriority?>(
                    value: priority,
                    child: Text(priority.displayName),
                  ),
                ),
              ],
              onChanged: onPriorityChanged,
            ),
          ),
          
          const SizedBox(width: 12),
          
          // Clear filters button
          IconButton(
            onPressed: onClearFilters,
            icon: const Icon(Icons.clear_all),
            tooltip: 'Clear Filters',
          ),
        ],
      ),
    );
  }
}
