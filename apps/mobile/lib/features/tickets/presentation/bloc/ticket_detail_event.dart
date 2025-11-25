part of 'ticket_detail_bloc.dart';

/// Base class for ticket detail events
abstract class TicketDetailEvent extends Equatable {
  const TicketDetailEvent();

  @override
  List<Object?> get props => [];
}

/// Event to load ticket details
class TicketDetailLoadRequested extends TicketDetailEvent {
  final String ticketId;

  const TicketDetailLoadRequested({required this.ticketId});

  @override
  List<Object> get props => [ticketId];
}

/// Event to update ticket
class TicketDetailUpdateRequested extends TicketDetailEvent {
  final String ticketId;
  final TicketStatus? status;
  final TicketPriority? priority;
  final String? assigneeId;

  const TicketDetailUpdateRequested({
    required this.ticketId,
    this.status,
    this.priority,
    this.assigneeId,
  });

  @override
  List<Object?> get props => [ticketId, status, priority, assigneeId];
}
