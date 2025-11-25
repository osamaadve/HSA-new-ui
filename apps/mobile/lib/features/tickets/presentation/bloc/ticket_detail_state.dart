part of 'ticket_detail_bloc.dart';

/// Base class for ticket detail states
abstract class TicketDetailState extends Equatable {
  const TicketDetailState();

  @override
  List<Object?> get props => [];
}

/// Initial state
class TicketDetailInitial extends TicketDetailState {
  const TicketDetailInitial();
}

/// Loading state
class TicketDetailLoading extends TicketDetailState {
  const TicketDetailLoading();
}

/// Loaded state with ticket details
class TicketDetailLoaded extends TicketDetailState {
  final Ticket ticket;
  final List<dynamic> messages;
  final List<dynamic> activities;

  const TicketDetailLoaded({
    required this.ticket,
    required this.messages,
    required this.activities,
  });

  @override
  List<Object> get props => [ticket, messages, activities];
}

/// Error state
class TicketDetailError extends TicketDetailState {
  final String message;

  const TicketDetailError({required this.message});

  @override
  List<Object> get props => [message];
}
