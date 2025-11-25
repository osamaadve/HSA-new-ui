import 'package:dartz/dartz.dart';
import 'dart:io';

import '../entities/message.dart';
import '../repositories/chat_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for sending a chat message
class SendMessageUseCase implements UseCase<Message, SendMessageParams> {
  final ChatRepository repository;

  SendMessageUseCase(this.repository);

  @override
  Future<Either<Failure, Message>> call(SendMessageParams params) async {
    return await repository.sendMessage(
      text: params.text,
      ticketId: params.ticketId,
      attachments: params.attachments,
      metadata: params.metadata,
    );
  }
}

/// Parameters for SendMessageUseCase
class SendMessageParams {
  final String text;
  final String? ticketId;
  final List<File>? attachments;
  final Map<String, dynamic>? metadata;

  SendMessageParams({
    required this.text,
    this.ticketId,
    this.attachments,
    this.metadata,
  });
}
