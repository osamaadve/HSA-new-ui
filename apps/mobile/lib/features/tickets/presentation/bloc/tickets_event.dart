part of 'tickets_bloc.dart';

/// Base class for tickets events
abstract class TicketsEvent extends Equatable {
  const TicketsEvent();

  @override
  List<Object?> get props => [];
}

/// Event to load initial tickets
class TicketsLoadRequested extends TicketsEvent {
  const TicketsLoadRequested();
}

/// Event to refresh tickets
class TicketsRefreshRequested extends TicketsEvent {
  const TicketsRefreshRequested();
}

/// Event to load more tickets (pagination)
class TicketsLoadMoreRequested extends TicketsEvent {
  const TicketsLoadMoreRequested();
}

/// Event to create a new ticket
class TicketsCreateRequested extends TicketsEvent {
  final String title;
  final String description;
  final TicketPriority priority;
  final String categoryId;
  final List<String> tags;
  final String customerId;
  final List<File> attachments;

  const TicketsCreateRequested({
    required this.title,
    required this.description,
    required this.priority,
    required this.categoryId,
    required this.tags,
    required this.customerId,
    this.attachments = const [],
  });

  @override
  List<Object> get props => [
        title,
        description,
        priority,
        categoryId,
        tags,
        customerId,
        attachments,
      ];
}

/// Event to search tickets
class TicketsSearchRequested extends TicketsEvent {
  final String query;

  const TicketsSearchRequested({required this.query});

  @override
  List<Object> get props => [query];
}

/// Event to filter tickets
class TicketsFilterRequested extends TicketsEvent {
  final TicketStatus? status;
  final TicketPriority? priority;
  final String? categoryId;

  const TicketsFilterRequested({
    this.status,
    this.priority,
    this.categoryId,
  });

  @override
  List<Object?> get props => [status, priority, categoryId];
}
