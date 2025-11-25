import 'package:dartz/dartz.dart';

import '../entities/message.dart';
import '../repositories/chat_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for retrying a failed message
class RetryMessageUseCase implements UseCase<Message, RetryMessageParams> {
  final ChatRepository repository;

  RetryMessageUseCase(this.repository);

  @override
  Future<Either<Failure, Message>> call(RetryMessageParams params) async {
    return await repository.retryMessage(params.messageId);
  }
}

/// Parameters for RetryMessageUseCase
class RetryMessageParams {
  final String messageId;

  RetryMessageParams({required this.messageId});
}
