import 'package:dartz/dartz.dart';

import '../entities/ticket.dart';
import '../../../../core/error/failure.dart';

/// Abstract repository interface for ticket management
abstract class TicketsRepository {
  /// Get list of tickets with optional filtering
  Future<Either<Failure, List<Ticket>>> getTickets({
    int page = 1,
    int limit = 20,
    String? search,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    bool forceRefresh = false,
  });

  /// Get ticket by ID
  Future<Either<Failure, Ticket>> getTicketById(String id);

  /// Create new ticket
  Future<Either<Failure, Ticket>> createTicket({
    required String title,
    required String description,
    required TicketPriority priority,
    required String category,
    List<String> tags = const [],
    Map<String, dynamic>? metadata,
  });

  /// Update existing ticket
  Future<Either<Failure, Ticket>> updateTicket({
    required String id,
    String? title,
    String? description,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    String? assignedAgentId,
    List<String>? tags,
    Map<String, dynamic>? metadata,
  });

  /// Delete ticket
  Future<Either<Failure, void>> deleteTicket(String id);
}
