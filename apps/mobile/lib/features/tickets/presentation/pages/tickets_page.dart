import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../bloc/tickets_bloc.dart';
import '../widgets/ticket_list_item.dart';
import '../widgets/tickets_filter_bar.dart';
import '../widgets/tickets_search_bar.dart';
import '../../domain/entities/ticket.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Page displaying list of tickets with filtering and search
class TicketsPage extends StatefulWidget {
  const TicketsPage({super.key});

  @override
  State<TicketsPage> createState() => _TicketsPageState();
}

class _TicketsPageState extends State<TicketsPage> with TickerProviderStateMixin {
  final ScrollController _scrollController = ScrollController();
  late TabController _tabController;
  
  String _searchQuery = '';
  TicketStatus? _selectedStatus;
  TicketPriority? _selectedPriority;
  bool _showFilters = false;

  final List<TicketStatusTab> _statusTabs = [
    TicketStatusTab(label: 'All', status: null, icon: Icons.all_inbox),
    TicketStatusTab(label: 'Open', status: TicketStatus.open, icon: Icons.new_releases),
    TicketStatusTab(label: 'In Progress', status: TicketStatus.inProgress, icon: Icons.hourglass_empty),
    TicketStatusTab(label: 'Resolved', status: TicketStatus.resolved, icon: Icons.check_circle),
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: _statusTabs.length, vsync: this);
    _tabController.addListener(_onTabChanged);
    
    // Load initial tickets
    context.read<TicketsBloc>().add(TicketsLoadRequested());
    
    // Setup infinite scroll
    _scrollController.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Support Tickets'),
        elevation: 0,
        actions: [
          IconButton(
            onPressed: _toggleFilters,
            icon: Icon(
              _showFilters ? Icons.filter_list : Icons.filter_list_outlined,
            ),
          ),
          IconButton(
            onPressed: _refreshTickets,
            icon: const Icon(Icons.refresh),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: Size.fromHeight(_showFilters ? 160 : 100),
          child: Column(
            children: [
              // Search bar
              TicketsSearchBar(
                onSearchChanged: _onSearchChanged,
              ),
              
              // Status tabs
              TabBar(
                controller: _tabController,
                isScrollable: true,
                labelColor: Theme.of(context).primaryColor,
                unselectedLabelColor: Colors.grey,
                indicatorColor: Theme.of(context).primaryColor,
                tabs: _statusTabs.map((tab) => Tab(
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(tab.icon, size: 16),
                      const SizedBox(width: 4),
                      Text(tab.label),
                    ],
                  ),
                )).toList(),
              ),
              
              // Filter bar
              if (_showFilters)
                TicketsFilterBar(
                  selectedPriority: _selectedPriority,
                  onPriorityChanged: _onPriorityChanged,
                  onClearFilters: _clearFilters,
                ),
            ],
          ),
        ),
      ),
      
      body: BlocConsumer<TicketsBloc, TicketsState>(
        listener: (context, state) {
          if (state is TicketsError) {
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
          if (state is TicketsLoading && state.tickets.isEmpty) {
            return const Center(
              child: CircularProgressIndicator(),
            );
          }
          
          if (state is TicketsLoaded && state.tickets.isEmpty) {
            return _buildEmptyState();
          }
          
          final tickets = state is TicketsLoaded ? state.tickets : <Ticket>[];
          final filteredTickets = _filterTickets(tickets);
          
          return RefreshIndicator(
            onRefresh: () async {
              context.read<TicketsBloc>().add(TicketsRefreshRequested());
            },
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.all(16),
              itemCount: filteredTickets.length + (state.hasReachedMax ? 0 : 1),
              itemBuilder: (context, index) {
                if (index >= filteredTickets.length) {
                  return const Center(
                    child: Padding(
                      padding: EdgeInsets.all(16),
                      child: CircularProgressIndicator(),
                    ),
                  );
                }
                
                final ticket = filteredTickets[index];
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: TicketListItem(
                    ticket: ticket,
                    onTap: () => _openTicketDetail(ticket.id),
                  ),
                );
              },
            ),
          );
        },
      ),
      
      floatingActionButton: FloatingActionButton(
        onPressed: _createNewTicket,
        tooltip: 'Create New Ticket',
        child: const Icon(Icons.add),
      ),
    );
  }

  /// Build empty state widget
  Widget _buildEmptyState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.support_outlined,
              size: 80,
              color: Colors.grey[400],
            ),
            
            const SizedBox(height: 24),
            
            Text(
              'No tickets found',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                color: Colors.grey[600],
              ),
            ),
            
            const SizedBox(height: 12),
            
            Text(
              _searchQuery.isNotEmpty || _selectedStatus != null || _selectedPriority != null
                  ? 'Try adjusting your search or filters'
                  : 'Create your first support ticket to get started',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Colors.grey[500],
              ),
              textAlign: TextAlign.center,
            ),
            
            const SizedBox(height: 32),
            
            ElevatedButton.icon(
              onPressed: _createNewTicket,
              icon: const Icon(Icons.add),
              label: const Text('Create New Ticket'),
            ),
          ],
        ),
      ),
    );
  }

  /// Filter tickets based on current criteria
  List<Ticket> _filterTickets(List<Ticket> tickets) {
    return tickets.where((ticket) {
      // Status filter
      if (_selectedStatus != null && ticket.status != _selectedStatus) {
        return false;
      }
      
      // Priority filter
      if (_selectedPriority != null && ticket.priority != _selectedPriority) {
        return false;
      }
      
      // Search filter
      if (_searchQuery.isNotEmpty) {
        final query = _searchQuery.toLowerCase();
        return ticket.title.toLowerCase().contains(query) ||
               ticket.description?.toLowerCase().contains(query) == true ||
               ticket.ticketNumber.toLowerCase().contains(query);
      }
      
      return true;
    }).toList();
  }

  /// Handle tab change
  void _onTabChanged() {
    final selectedTab = _statusTabs[_tabController.index];
    setState(() {
      _selectedStatus = selectedTab.status;
    });
  }

  /// Handle search change
  void _onSearchChanged(String query) {
    setState(() {
      _searchQuery = query;
    });
  }

  /// Handle priority filter change
  void _onPriorityChanged(TicketPriority? priority) {
    setState(() {
      _selectedPriority = priority;
    });
  }

  /// Clear all filters
  void _clearFilters() {
    setState(() {
      _selectedPriority = null;
      _searchQuery = '';
    });
    _tabController.animateTo(0); // Go to "All" tab
  }

  /// Toggle filters visibility
  void _toggleFilters() {
    setState(() {
      _showFilters = !_showFilters;
    });
  }

  /// Refresh tickets
  void _refreshTickets() {
    context.read<TicketsBloc>().add(TicketsRefreshRequested());
  }

  /// Handle scroll for pagination
  void _onScroll() {
    if (_isBottom) {
      context.read<TicketsBloc>().add(TicketsLoadMoreRequested());
    }
  }

  /// Check if scrolled to bottom
  bool get _isBottom {
    if (!_scrollController.hasClients) return false;
    final maxScroll = _scrollController.position.maxScrollExtent;
    final currentScroll = _scrollController.offset;
    return currentScroll >= (maxScroll * 0.9);
  }

  /// Navigate to ticket detail
  void _openTicketDetail(String ticketId) {
    context.go('/tickets/$ticketId');
  }

  /// Navigate to create ticket
  void _createNewTicket() {
    context.go('/tickets/create');
  }
}

/// Data class for status tabs
class TicketStatusTab {
  final String label;
  final TicketStatus? status;
  final IconData icon;

  TicketStatusTab({
    required this.label,
    required this.status,
    required this.icon,
  });
}
