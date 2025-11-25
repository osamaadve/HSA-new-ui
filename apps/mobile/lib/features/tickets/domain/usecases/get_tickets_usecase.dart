import 'package:dartz/dartz.dart';

import '../entities/ticket.dart';
import '../repositories/tickets_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for getting tickets
class GetTicketsUseCase implements UseCase<List<Ticket>, GetTicketsParams> {
  final TicketsRepository repository;

  GetTicketsUseCase(this.repository);

  @override
  Future<Either<Failure, List<Ticket>>> call(GetTicketsParams params) async {
    return await repository.getTickets(
      page: params.page,
      limit: params.limit,
      search: params.search,
      status: params.status,
      priority: params.priority,
      category: params.category,
      forceRefresh: params.forceRefresh,
    );
  }
}

/// Parameters for GetTicketsUseCase
class GetTicketsParams {
  final int page;
  final int limit;
  final String? search;
  final TicketStatus? status;
  final TicketPriority? priority;
  final String? category;
  final bool forceRefresh;

  GetTicketsParams({
    this.page = 1,
    this.limit = 20,
    this.search,
    this.status,
    this.priority,
    this.category,
    this.forceRefresh = false,
  });
}
