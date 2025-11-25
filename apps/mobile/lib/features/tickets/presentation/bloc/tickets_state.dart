part of 'tickets_bloc.dart';

/// Base class for tickets states
abstract class TicketsState extends Equatable {
  const TicketsState();

  @override
  List<Object?> get props => [];
}

/// Initial state
class TicketsInitial extends TicketsState {
  const TicketsInitial();
}

/// Loading state
class TicketsLoading extends TicketsState {
  const TicketsLoading();
}

/// Loaded state with tickets list
class TicketsLoaded extends TicketsState {
  final List<Ticket> tickets;
  final bool hasReachedMax;

  const TicketsLoaded({
    required this.tickets,
    required this.hasReachedMax,
  });

  @override
  List<Object> get props => [tickets, hasReachedMax];
}

/// Error state
class TicketsError extends TicketsState {
  final String message;

  const TicketsError({required this.message});

  @override
  List<Object> get props => [message];
}
