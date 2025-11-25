import 'package:dartz/dartz.dart';

import '../entities/ticket.dart';
import '../repositories/tickets_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for getting ticket details
class GetTicketDetailUseCase implements UseCase<Ticket, GetTicketDetailParams> {
  final TicketsRepository repository;

  GetTicketDetailUseCase(this.repository);

  @override
  Future<Either<Failure, Ticket>> call(GetTicketDetailParams params) async {
    return await repository.getTicketById(params.ticketId);
  }
}

/// Parameters for GetTicketDetailUseCase
class GetTicketDetailParams {
  final String ticketId;

  GetTicketDetailParams({required this.ticketId});
}
