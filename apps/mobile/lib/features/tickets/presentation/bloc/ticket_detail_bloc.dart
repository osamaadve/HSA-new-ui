import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';

import '../../domain/entities/ticket.dart';
import '../../../../core/utils/logger.dart';

part 'ticket_detail_event.dart';
part 'ticket_detail_state.dart';

/// BLoC for managing ticket detail
class TicketDetailBloc extends Bloc<TicketDetailEvent, TicketDetailState> {
  TicketDetailBloc() : super(TicketDetailInitial()) {
    on<TicketDetailLoadRequested>(_onLoadRequested);
    on<TicketDetailUpdateRequested>(_onUpdateRequested);
  }

  /// Handle ticket detail load
  Future<void> _onLoadRequested(
    TicketDetailLoadRequested event,
    Emitter<TicketDetailState> emit,
  ) async {
    try {
      Logger.bloc('TicketDetailBloc', 'TicketDetailLoadRequested', state: event.ticketId);
      emit(TicketDetailLoading());

      // Simulate API call
      await Future.delayed(const Duration(seconds: 1));
      
      final ticket = _generateDemoTicket(event.ticketId);
      final messages = _generateDemoMessages();
      final activities = _generateDemoActivities();
      
      emit(TicketDetailLoaded(
        ticket: ticket,
        messages: messages,
        activities: activities,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error loading ticket detail: $error', stackTrace: stackTrace);
      emit(TicketDetailError(message: 'Failed to load ticket details'));
    }
  }

  /// Handle ticket update
  Future<void> _onUpdateRequested(
    TicketDetailUpdateRequested event,
    Emitter<TicketDetailState> emit,
  ) async {
    try {
      Logger.bloc('TicketDetailBloc', 'TicketDetailUpdateRequested', state: event.ticketId);
      
      final currentState = state;
      if (currentState is! TicketDetailLoaded) return;

      // Simulate API call
      await Future.delayed(const Duration(seconds: 1));
      
      final updatedTicket = currentState.ticket.copyWith(
        status: event.status ?? currentState.ticket.status,
        priority: event.priority ?? currentState.ticket.priority,
        updatedAt: DateTime.now(),
      );
      
      emit(TicketDetailLoaded(
        ticket: updatedTicket,
        messages: currentState.messages,
        activities: currentState.activities,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error updating ticket: $error', stackTrace: stackTrace);
      emit(TicketDetailError(message: 'Failed to update ticket'));
    }
  }

  /// Generate demo ticket for development
  Ticket _generateDemoTicket(String ticketId) {
    final now = DateTime.now();
    
    return Ticket(
      id: ticketId,
      ticketNumber: 'HSA-1001',
      title: 'Login issues with mobile app',
      description: 'I\'m experiencing problems logging into the mobile application. The app crashes immediately after entering my credentials. This started happening after the latest update.\n\nSteps to reproduce:\n1. Open the mobile app\n2. Enter email and password\n3. Tap Sign In button\n4. App crashes\n\nDevice: iPhone 12 Pro\nOS: iOS 16.2\nApp version: 2.1.0',
      status: TicketStatus.inProgress,
      priority: TicketPriority.high,
      categoryId: '1',
      categoryName: 'Technical Issue',
      customerId: 'customer_1',
      customerName: 'John Doe',
      customerEmail: 'john.doe@example.com',
      assigneeId: 'agent_1',
      assigneeName: 'Sarah Johnson',
      teamId: 'team_1',
      teamName: 'Mobile Support Team',
      createdAt: now.subtract(const Duration(hours: 2)),
      updatedAt: now.subtract(const Duration(minutes: 15)),
      assignedAt: now.subtract(const Duration(hours: 1, minutes: 30)),
      slaDeadline: now.add(const Duration(hours: 22)),
      tags: ['mobile', 'ios', 'crash', 'urgent'],
      source: TicketSource.mobile,
    );
  }

  /// Generate demo messages
  List<dynamic> _generateDemoMessages() {
    return [
      // This would be actual Message objects in a real implementation
      'Initial message from customer',
      'Support agent response',
      'Customer follow-up',
    ];
  }

  /// Generate demo activities
  List<dynamic> _generateDemoActivities() {
    return [
      // This would be actual Activity objects in a real implementation
      'Ticket created',
      'Assigned to Sarah Johnson',
      'Status changed to In Progress',
    ];
  }
}
