import 'package:dartz/dartz.dart';
import 'dart:io';

import '../../domain/entities/message.dart';
import '../../domain/repositories/chat_repository.dart';
import '../datasources/chat_local_datasource.dart';
import '../datasources/chat_remote_datasource.dart';
import '../models/message_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Implementation of ChatRepository
class ChatRepositoryImpl implements ChatRepository {
  final ChatLocalDataSource localDataSource;
  final ChatRemoteDataSource remoteDataSource;

  ChatRepositoryImpl({
    required this.localDataSource,
    required this.remoteDataSource,
  });

  @override
  Future<Either<Failure, List<Message>>> getMessages({
    String? ticketId,
    int page = 1,
    int limit = 50,
    bool forceRefresh = false,
  }) async {
    try {
      Logger.info('Getting messages: ticketId=$ticketId, page=$page, limit=$limit');
      
      final conversationId = ticketId ?? 'general';
      
      // Try to get from cache first if not forcing refresh
      if (!forceRefresh && page == 1) {
        final cachedMessages = await localDataSource.getCachedMessages(conversationId);
        if (cachedMessages.isNotEmpty) {
          Logger.info('Retrieved messages from cache: ${cachedMessages.length}');
          return Right(cachedMessages);
        }
      }

      // Get from remote
      final remoteMessages = await remoteDataSource.getMessages(
        ticketId: ticketId,
        page: page,
        limit: limit,
      );
      
      // Cache the messages if it's the first page
      if (page == 1) {
        await localDataSource.cacheMessages(conversationId, remoteMessages);
      }
      
      Logger.info('Retrieved messages from remote: ${remoteMessages.length}');
      return Right(remoteMessages);
    } on Failure catch (failure) {
      Logger.error('Get messages failed: ${failure.message}');
      
      // Return cached data if available on network failure
      if (failure is NetworkFailure) {
        final conversationId = ticketId ?? 'general';
        final cachedMessages = await localDataSource.getCachedMessages(conversationId);
        if (cachedMessages.isNotEmpty) {
          Logger.info('Returning cached messages due to network failure');
          return Right(cachedMessages);
        }
      }
      
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get messages error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Message>> sendMessage({
    required String text,
    String? ticketId,
    List<File>? attachments,
    Map<String, dynamic>? metadata,
  }) async {
    try {
      Logger.info('Sending message: text=$text, ticketId=$ticketId');
      
      final newMessage = await remoteDataSource.sendMessage(
        text: text,
        ticketId: ticketId,
        attachments: attachments,
        metadata: metadata,
      );
      
      // Cache the new message
      final conversationId = ticketId ?? 'general';
      await localDataSource.cacheMessage(conversationId, newMessage);
      
      Logger.info('Sent message: ${newMessage.id}');
      return Right(newMessage);
    } on Failure catch (failure) {
      Logger.error('Send message failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected send message error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Message>> retryMessage(String messageId) async {
    try {
      Logger.info('Retrying message: $messageId');
      
      final retriedMessage = await remoteDataSource.retryMessage(messageId);
      
      // Update cache
      final cachedMessage = await localDataSource.getCachedMessage(messageId);
      if (cachedMessage != null) {
        final conversationId = cachedMessage.ticketId ?? 'general';
        await localDataSource.cacheMessage(conversationId, retriedMessage);
      }
      
      Logger.info('Retried message: $messageId');
      return Right(retriedMessage);
    } on Failure catch (failure) {
      Logger.error('Retry message failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected retry message error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> deleteMessage(String messageId) async {
    try {
      Logger.info('Deleting message: $messageId');
      
      await remoteDataSource.deleteMessage(messageId);
      
      // Remove from cache would require conversation ID which we don't have here
      // In a real implementation, you might want to track this differently
      
      Logger.info('Deleted message: $messageId');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Delete message failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected delete message error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> markMessageAsRead(String messageId) async {
    try {
      Logger.info('Marking message as read: $messageId');
      
      await remoteDataSource.markMessageAsRead(messageId);
      
      // Update local status
      await localDataSource.updateMessageStatus(messageId, 'read');
      
      Logger.info('Marked message as read: $messageId');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Mark message as read failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected mark message as read error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }
}
