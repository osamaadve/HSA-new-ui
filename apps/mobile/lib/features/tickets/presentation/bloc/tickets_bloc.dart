import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'dart:io';

import '../../domain/entities/ticket.dart';
import '../../../../core/utils/logger.dart';

part 'tickets_event.dart';
part 'tickets_state.dart';

/// BLoC for managing tickets list
class TicketsBloc extends Bloc<TicketsEvent, TicketsState> {
  static const int _pageSize = 20;

  TicketsBloc() : super(TicketsInitial()) {
    on<TicketsLoadRequested>(_onLoadRequested);
    on<TicketsRefreshRequested>(_onRefreshRequested);
    on<TicketsLoadMoreRequested>(_onLoadMoreRequested);
    on<TicketsCreateRequested>(_onCreateRequested);
    on<TicketsSearchRequested>(_onSearchRequested);
  }

  /// Handle initial tickets load
  Future<void> _onLoadRequested(
    TicketsLoadRequested event,
    Emitter<TicketsState> emit,
  ) async {
    try {
      Logger.bloc('TicketsBloc', 'TicketsLoadRequested');
      emit(TicketsLoading());

      // Simulate API call with demo data
      await Future.delayed(const Duration(seconds: 1));
      
      final tickets = _generateDemoTickets();
      
      emit(TicketsLoaded(
        tickets: tickets,
        hasReachedMax: tickets.length < _pageSize,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error loading tickets: $error', stackTrace: stackTrace);
      emit(TicketsError(message: 'Failed to load tickets'));
    }
  }

  /// Handle refresh tickets
  Future<void> _onRefreshRequested(
    TicketsRefreshRequested event,
    Emitter<TicketsState> emit,
  ) async {
    try {
      Logger.bloc('TicketsBloc', 'TicketsRefreshRequested');
      
      // Simulate API call
      await Future.delayed(const Duration(milliseconds: 500));
      
      final tickets = _generateDemoTickets();
      
      emit(TicketsLoaded(
        tickets: tickets,
        hasReachedMax: tickets.length < _pageSize,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error refreshing tickets: $error', stackTrace: stackTrace);
      emit(TicketsError(message: 'Failed to refresh tickets'));
    }
  }

  /// Handle load more tickets
  Future<void> _onLoadMoreRequested(
    TicketsLoadMoreRequested event,
    Emitter<TicketsState> emit,
  ) async {
    try {
      Logger.bloc('TicketsBloc', 'TicketsLoadMoreRequested');
      
      final currentState = state;
      if (currentState is! TicketsLoaded || currentState.hasReachedMax) {
        return;
      }

      // Simulate API call
      await Future.delayed(const Duration(milliseconds: 500));
      
      final moreTickets = _generateDemoTickets(offset: currentState.tickets.length);
      
      emit(TicketsLoaded(
        tickets: [...currentState.tickets, ...moreTickets],
        hasReachedMax: moreTickets.length < _pageSize,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error loading more tickets: $error', stackTrace: stackTrace);
      // Keep current state, just log error
    }
  }

  /// Handle create ticket
  Future<void> _onCreateRequested(
    TicketsCreateRequested event,
    Emitter<TicketsState> emit,
  ) async {
    try {
      Logger.bloc('TicketsBloc', 'TicketsCreateRequested', state: event.title);
      
      // Simulate API call
      await Future.delayed(const Duration(seconds: 2));
      
      final newTicket = Ticket(
        id: DateTime.now().millisecondsSinceEpoch.toString(),
        ticketNumber: 'HSA-${DateTime.now().millisecondsSinceEpoch.toString().substring(8)}',
        title: event.title,
        description: event.description,
        status: TicketStatus.open,
        priority: event.priority,
        categoryId: event.categoryId,
        categoryName: _getCategoryName(event.categoryId),
        customerId: event.customerId,
        customerName: 'Current User',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        tags: event.tags,
        source: TicketSource.mobile,
      );
      
      final currentState = state;
      if (currentState is TicketsLoaded) {
        emit(TicketsLoaded(
          tickets: [newTicket, ...currentState.tickets],
          hasReachedMax: currentState.hasReachedMax,
        ));
      } else {
        emit(TicketsLoaded(
          tickets: [newTicket],
          hasReachedMax: false,
        ));
      }
    } catch (error, stackTrace) {
      Logger.error('Error creating ticket: $error', stackTrace: stackTrace);
      emit(TicketsError(message: 'Failed to create ticket'));
    }
  }

  /// Handle search tickets
  Future<void> _onSearchRequested(
    TicketsSearchRequested event,
    Emitter<TicketsState> emit,
  ) async {
    try {
      Logger.bloc('TicketsBloc', 'TicketsSearchRequested', state: event.query);
      emit(TicketsLoading());

      // Simulate API call
      await Future.delayed(const Duration(milliseconds: 800));
      
      final allTickets = _generateDemoTickets();
      final filteredTickets = allTickets.where((ticket) {
        final query = event.query.toLowerCase();
        return ticket.title.toLowerCase().contains(query) ||
               ticket.description?.toLowerCase().contains(query) == true ||
               ticket.ticketNumber.toLowerCase().contains(query);
      }).toList();
      
      emit(TicketsLoaded(
        tickets: filteredTickets,
        hasReachedMax: true,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error searching tickets: $error', stackTrace: stackTrace);
      emit(TicketsError(message: 'Failed to search tickets'));
    }
  }

  /// Generate demo tickets for development
  List<Ticket> _generateDemoTickets({int offset = 0}) {
    final demoTitles = [
      'Login issues with mobile app',
      'Payment processing error',
      'Account access problems',
      'Feature request: Dark mode',
      'Bug: App crashes on startup',
      'Need help with billing',
      'Cannot upload files',
      'Performance issues',
      'Integration problems',
      'Data export request',
      'Password reset not working',
      'Two-factor authentication setup',
      'API rate limiting issues',
      'Database connection timeout',
      'Email notifications not received',
      'Profile picture upload fails',
      'Search functionality broken',
      'Mobile app won\'t sync',
      'Report generation error',
      'User permissions issue',
    ];

    final priorities = [
      TicketPriority.low,
      TicketPriority.medium,
      TicketPriority.high,
      TicketPriority.critical,
    ];

    final statuses = [
      TicketStatus.open,
      TicketStatus.inProgress,
      TicketStatus.pending,
      TicketStatus.resolved,
      TicketStatus.closed,
    ];

    final categories = ['1', '2', '3', '4', '5', '6'];

    return List.generate(_pageSize, (index) {
      final actualIndex = offset + index;
      if (actualIndex >= demoTitles.length) return null;
      
      final now = DateTime.now();
      final createdAt = now.subtract(Duration(
        hours: actualIndex * 6,
        minutes: actualIndex * 15,
      ));
      
      return Ticket(
        id: 'ticket_${actualIndex + 1}',
        ticketNumber: 'HSA-${(1000 + actualIndex + 1).toString()}',
        title: demoTitles[actualIndex % demoTitles.length],
        description: 'Detailed description for ${demoTitles[actualIndex % demoTitles.length]}. This includes more information about the issue and steps taken so far.',
        status: statuses[actualIndex % statuses.length],
        priority: priorities[actualIndex % priorities.length],
        categoryId: categories[actualIndex % categories.length],
        categoryName: _getCategoryName(categories[actualIndex % categories.length]),
        customerId: 'customer_1',
        customerName: 'John Doe',
        customerEmail: 'john.doe@example.com',
        assigneeId: actualIndex % 3 == 0 ? 'agent_1' : null,
        assigneeName: actualIndex % 3 == 0 ? 'Support Agent' : null,
        createdAt: createdAt,
        updatedAt: createdAt.add(Duration(minutes: actualIndex * 10)),
        slaDeadline: actualIndex % 4 == 0 
            ? createdAt.add(const Duration(hours: 24))
            : null,
        tags: actualIndex % 2 == 0 
            ? ['urgent', 'mobile']
            : ['web', 'feature'],
        source: TicketSource.mobile,
      );
    }).where((ticket) => ticket != null).cast<Ticket>().toList();
  }

  /// Get category name by ID
  String _getCategoryName(String categoryId) {
    switch (categoryId) {
      case '1':
        return 'Technical Issue';
      case '2':
        return 'Billing Question';
      case '3':
        return 'Account Access';
      case '4':
        return 'Feature Request';
      case '5':
        return 'Bug Report';
      case '6':
        return 'General Support';
      default:
        return 'Unknown';
    }
  }
}
