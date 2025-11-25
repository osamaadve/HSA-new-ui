import 'package:dartz/dartz.dart';
import 'dart:io';

import '../entities/message.dart';
import '../../../../core/error/failure.dart';

/// Abstract repository interface for chat management
abstract class ChatRepository {
  /// Get messages for a conversation or ticket
  Future<Either<Failure, List<Message>>> getMessages({
    String? ticketId,
    int page = 1,
    int limit = 50,
    bool forceRefresh = false,
  });

  /// Send a new message
  Future<Either<Failure, Message>> sendMessage({
    required String text,
    String? ticketId,
    List<File>? attachments,
    Map<String, dynamic>? metadata,
  });

  /// Retry failed message
  Future<Either<Failure, Message>> retryMessage(String messageId);

  /// Delete a message
  Future<Either<Failure, void>> deleteMessage(String messageId);

  /// Mark message as read
  Future<Either<Failure, void>> markMessageAsRead(String messageId);
}
