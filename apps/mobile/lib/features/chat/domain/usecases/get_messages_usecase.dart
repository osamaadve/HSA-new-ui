import 'package:dartz/dartz.dart';

import '../entities/message.dart';
import '../repositories/chat_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for getting chat messages
class GetMessagesUseCase implements UseCase<List<Message>, GetMessagesParams> {
  final ChatRepository repository;

  GetMessagesUseCase(this.repository);

  @override
  Future<Either<Failure, List<Message>>> call(GetMessagesParams params) async {
    return await repository.getMessages(
      ticketId: params.ticketId,
      page: params.page,
      limit: params.limit,
      forceRefresh: params.forceRefresh,
    );
  }
}

/// Parameters for GetMessagesUseCase
class GetMessagesParams {
  final String? ticketId;
  final int page;
  final int limit;
  final bool forceRefresh;

  GetMessagesParams({
    this.ticketId,
    this.page = 1,
    this.limit = 50,
    this.forceRefresh = false,
  });
}
