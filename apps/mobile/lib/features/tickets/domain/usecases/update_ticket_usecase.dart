import 'package:dartz/dartz.dart';

import '../entities/ticket.dart';
import '../repositories/tickets_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for updating a ticket
class UpdateTicketUseCase implements UseCase<Ticket, UpdateTicketParams> {
  final TicketsRepository repository;

  UpdateTicketUseCase(this.repository);

  @override
  Future<Either<Failure, Ticket>> call(UpdateTicketParams params) async {
    return await repository.updateTicket(
      id: params.id,
      title: params.title,
      description: params.description,
      status: params.status,
      priority: params.priority,
      category: params.category,
      assignedAgentId: params.assignedAgentId,
      tags: params.tags,
      metadata: params.metadata,
    );
  }
}

/// Parameters for UpdateTicketUseCase
class UpdateTicketParams {
  final String id;
  final String? title;
  final String? description;
  final TicketStatus? status;
  final TicketPriority? priority;
  final String? category;
  final String? assignedAgentId;
  final List<String>? tags;
  final Map<String, dynamic>? metadata;

  UpdateTicketParams({
    required this.id,
    this.title,
    this.description,
    this.status,
    this.priority,
    this.category,
    this.assignedAgentId,
    this.tags,
    this.metadata,
  });
}
