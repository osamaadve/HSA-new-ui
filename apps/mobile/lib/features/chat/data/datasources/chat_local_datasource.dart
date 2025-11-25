import 'package:hive/hive.dart';

import '../models/message_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract chat local data source
abstract class ChatLocalDataSource {
  Future<List<MessageModel>> getCachedMessages(String conversationId);
  Future<void> cacheMessages(String conversationId, List<MessageModel> messages);
  Future<void> cacheMessage(String conversationId, MessageModel message);
  Future<void> clearCachedMessages(String conversationId);
  Future<MessageModel?> getCachedMessage(String messageId);
  Future<void> updateMessageStatus(String messageId, String status);
}

/// Implementation of chat local data source using Hive
class ChatLocalDataSourceImpl implements ChatLocalDataSource {
  final Box _box;
  
  static const String _messagesPrefix = 'messages_';
  static const String _messagePrefix = 'message_';

  ChatLocalDataSourceImpl(this._box);

  @override
  Future<List<MessageModel>> getCachedMessages(String conversationId) async {
    try {
      final messagesData = _box.get('$_messagesPrefix$conversationId') as List<dynamic>?;
      if (messagesData != null) {
        Logger.info('Retrieved cached messages for conversation: $conversationId');
        return messagesData
            .map((data) => MessageModel.fromJson(Map<String, dynamic>.from(data)))
            .toList();
      }
      return [];
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached messages: $error', stackTrace: stackTrace);
      return [];
    }
  }

  @override
  Future<void> cacheMessages(String conversationId, List<MessageModel> messages) async {
    try {
      final messagesJson = messages.map((message) => message.toJson()).toList();
      await _box.put('$_messagesPrefix$conversationId', messagesJson);
      
      // Also cache individual messages
      for (final message in messages) {
        await _box.put('$_messagePrefix${message.id}', message.toJson());
      }
      
      Logger.info('Cached messages for conversation: $conversationId, count: ${messages.length}');
    } catch (error, stackTrace) {
      Logger.error('Error caching messages: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache messages');
    }
  }

  @override
  Future<void> cacheMessage(String conversationId, MessageModel message) async {
    try {
      // Cache individual message
      await _box.put('$_messagePrefix${message.id}', message.toJson());
      
      // Update messages list
      final existingMessages = await getCachedMessages(conversationId);
      final updatedMessages = existingMessages.where((m) => m.id != message.id).toList();
      updatedMessages.add(message);
      updatedMessages.sort((a, b) => a.createdAt.compareTo(b.createdAt));
      
      final messagesJson = updatedMessages.map((m) => m.toJson()).toList();
      await _box.put('$_messagesPrefix$conversationId', messagesJson);
      
      Logger.info('Cached message for conversation: $conversationId, messageId: ${message.id}');
    } catch (error, stackTrace) {
      Logger.error('Error caching message: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache message');
    }
  }

  @override
  Future<void> clearCachedMessages(String conversationId) async {
    try {
      await _box.delete('$_messagesPrefix$conversationId');
      Logger.info('Cleared cached messages for conversation: $conversationId');
    } catch (error, stackTrace) {
      Logger.error('Error clearing cached messages: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to clear cached messages');
    }
  }

  @override
  Future<MessageModel?> getCachedMessage(String messageId) async {
    try {
      final messageData = _box.get('$_messagePrefix$messageId');
      if (messageData != null) {
        Logger.info('Retrieved cached message: $messageId');
        return MessageModel.fromJson(Map<String, dynamic>.from(messageData));
      }
      return null;
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached message: $error', stackTrace: stackTrace);
      return null;
    }
  }

  @override
  Future<void> updateMessageStatus(String messageId, String status) async {
    try {
      final messageData = _box.get('$_messagePrefix$messageId');
      if (messageData != null) {
        final messageJson = Map<String, dynamic>.from(messageData);
        messageJson['status'] = status;
        await _box.put('$_messagePrefix$messageId', messageJson);
        Logger.info('Updated message status: $messageId -> $status');
      }
    } catch (error, stackTrace) {
      Logger.error('Error updating message status: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to update message status');
    }
  }
}
