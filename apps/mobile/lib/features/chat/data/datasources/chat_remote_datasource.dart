import 'package:dio/dio.dart';
import 'dart:io';

import '../models/message_model.dart';
import '../../domain/entities/message.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract chat remote data source
abstract class ChatRemoteDataSource {
  Future<List<MessageModel>> getMessages({
    String? ticketId,
    int page = 1,
    int limit = 50,
  });
  
  Future<MessageModel> sendMessage({
    required String text,
    String? ticketId,
    List<File>? attachments,
    Map<String, dynamic>? metadata,
  });
  
  Future<MessageModel> retryMessage(String messageId);
  
  Future<void> deleteMessage(String messageId);
  
  Future<void> markMessageAsRead(String messageId);
}

/// Implementation of chat remote data source using Dio
class ChatRemoteDataSourceImpl implements ChatRemoteDataSource {
  final Dio _dio;

  ChatRemoteDataSourceImpl(this._dio);

  @override
  Future<List<MessageModel>> getMessages({
    String? ticketId,
    int page = 1,
    int limit = 50,
  }) async {
    try {
      final queryParams = <String, dynamic>{
        'page': page,
        'limit': limit,
        if (ticketId != null) 'ticket_id': ticketId,
      };

      Logger.http('GET /messages', data: queryParams);
      
      final response = await _dio.get('/messages', queryParameters: queryParams);

      if (response.statusCode == 200) {
        final messagesData = response.data['messages'] as List<dynamic>;
        Logger.http('Get messages successful', data: {'count': messagesData.length});
        
        return messagesData
            .map((data) => MessageModel.fromJson(data as Map<String, dynamic>))
            .toList();
      } else {
        throw ServerFailure(
          message: 'Failed to get messages',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get messages error: ${error.message}');
      
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout) {
        throw NetworkFailure(message: 'Connection timeout');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get messages',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get messages error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<MessageModel> sendMessage({
    required String text,
    String? ticketId,
    List<File>? attachments,
    Map<String, dynamic>? metadata,
  }) async {
    try {
      final formData = FormData.fromMap({
        'text': text,
        if (ticketId != null) 'ticket_id': ticketId,
        if (metadata != null) 'metadata': metadata,
      });

      // Add attachments if any
      if (attachments != null) {
        for (int i = 0; i < attachments.length; i++) {
          final file = attachments[i];
          formData.files.add(MapEntry(
            'attachments[$i]',
            await MultipartFile.fromFile(
              file.path,
              filename: file.path.split('/').last,
            ),
          ));
        }
      }

      Logger.http('POST /messages', data: {'text': text, 'ticket_id': ticketId});
      
      final response = await _dio.post('/messages', data: formData);

      if (response.statusCode == 201) {
        final messageData = response.data['message'] as Map<String, dynamic>;
        Logger.http('Send message successful', data: {'message_id': messageData['id']});
        return MessageModel.fromJson(messageData);
      } else {
        throw ServerFailure(
          message: 'Failed to send message',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Send message error: ${error.message}');
      
      if (error.response?.statusCode == 401) {
        throw AuthFailure(message: 'Authentication required');
      }
      
      if (error.response?.statusCode == 422) {
        throw ValidationFailure(
          message: error.response?.data?['message'] ?? 'Invalid message data',
        );
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to send message',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected send message error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<MessageModel> retryMessage(String messageId) async {
    try {
      Logger.http('POST /messages/$messageId/retry');
      
      final response = await _dio.post('/messages/$messageId/retry');

      if (response.statusCode == 200) {
        final messageData = response.data['message'] as Map<String, dynamic>;
        Logger.http('Retry message successful', data: {'message_id': messageId});
        return MessageModel.fromJson(messageData);
      } else {
        throw ServerFailure(
          message: 'Failed to retry message',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Retry message error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Message not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to retry message',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected retry message error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> deleteMessage(String messageId) async {
    try {
      Logger.http('DELETE /messages/$messageId');
      
      final response = await _dio.delete('/messages/$messageId');

      if (response.statusCode == 200 || response.statusCode == 204) {
        Logger.http('Delete message successful', data: {'message_id': messageId});
      } else {
        throw ServerFailure(
          message: 'Failed to delete message',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Delete message error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Message not found');
      }
      
      if (error.response?.statusCode == 403) {
        throw AuthFailure(message: 'Access denied to message');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to delete message',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected delete message error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> markMessageAsRead(String messageId) async {
    try {
      Logger.http('PUT /messages/$messageId/read');
      
      final response = await _dio.put('/messages/$messageId/read');

      if (response.statusCode == 200) {
        Logger.http('Mark message as read successful', data: {'message_id': messageId});
      } else {
        throw ServerFailure(
          message: 'Failed to mark message as read',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Mark message as read error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Message not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to mark message as read',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected mark message as read error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }
}
