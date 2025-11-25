import 'package:dartz/dartz.dart';

import '../entities/ticket.dart';
import '../repositories/tickets_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for creating a new ticket
class CreateTicketUseCase implements UseCase<Ticket, CreateTicketParams> {
  final TicketsRepository repository;

  CreateTicketUseCase(this.repository);

  @override
  Future<Either<Failure, Ticket>> call(CreateTicketParams params) async {
    return await repository.createTicket(
      title: params.title,
      description: params.description,
      priority: params.priority,
      category: params.category,
      tags: params.tags,
      metadata: params.metadata,
    );
  }
}

/// Parameters for CreateTicketUseCase
class CreateTicketParams {
  final String title;
  final String description;
  final TicketPriority priority;
  final String category;
  final List<String> tags;
  final Map<String, dynamic>? metadata;

  CreateTicketParams({
    required this.title,
    required this.description,
    required this.priority,
    required this.category,
    this.tags = const [],
    this.metadata,
  });
}
