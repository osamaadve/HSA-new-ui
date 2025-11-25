import 'package:dio/dio.dart';

import '../models/ticket_model.dart';
import '../../domain/entities/ticket.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract tickets remote data source
abstract class TicketsRemoteDataSource {
  Future<List<TicketModel>> getTickets({
    int page = 1,
    int limit = 20,
    String? search,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
  });
  
  Future<TicketModel> getTicketById(String id);
  
  Future<TicketModel> createTicket({
    required String title,
    required String description,
    required TicketPriority priority,
    required String category,
    List<String> tags = const [],
    Map<String, dynamic>? metadata,
  });
  
  Future<TicketModel> updateTicket({
    required String id,
    String? title,
    String? description,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    String? assignedAgentId,
    List<String>? tags,
    Map<String, dynamic>? metadata,
  });
  
  Future<void> deleteTicket(String id);
}

/// Implementation of tickets remote data source using Dio
class TicketsRemoteDataSourceImpl implements TicketsRemoteDataSource {
  final Dio _dio;

  TicketsRemoteDataSourceImpl(this._dio);

  @override
  Future<List<TicketModel>> getTickets({
    int page = 1,
    int limit = 20,
    String? search,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
  }) async {
    try {
      final queryParams = <String, dynamic>{
        'page': page,
        'limit': limit,
        if (search != null) 'search': search,
        if (status != null) 'status': status.value,
        if (priority != null) 'priority': priority.value,
        if (category != null) 'category': category,
      };

      Logger.http('GET /tickets', data: queryParams);
      
      final response = await _dio.get('/tickets', queryParameters: queryParams);

      if (response.statusCode == 200) {
        final ticketsData = response.data['tickets'] as List<dynamic>;
        Logger.http('Get tickets successful', data: {'count': ticketsData.length});
        
        return ticketsData
            .map((data) => TicketModel.fromJson(data as Map<String, dynamic>))
            .toList();
      } else {
        throw ServerFailure(
          message: 'Failed to get tickets',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get tickets error: ${error.message}');
      
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout) {
        throw NetworkFailure(message: 'Connection timeout');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get tickets',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tickets error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TicketModel> getTicketById(String id) async {
    try {
      Logger.http('GET /tickets/$id');
      
      final response = await _dio.get('/tickets/$id');

      if (response.statusCode == 200) {
        final ticketData = response.data['ticket'] as Map<String, dynamic>;
        Logger.http('Get ticket by ID successful', data: {'ticket_id': id});
        return TicketModel.fromJson(ticketData);
      } else {
        throw ServerFailure(
          message: 'Failed to get ticket',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get ticket by ID error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Ticket not found');
      }
      
      if (error.response?.statusCode == 403) {
        throw AuthFailure(message: 'Access denied to ticket');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get ticket',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get ticket by ID error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TicketModel> createTicket({
    required String title,
    required String description,
    required TicketPriority priority,
    required String category,
    List<String> tags = const [],
    Map<String, dynamic>? metadata,
  }) async {
    try {
      final requestData = {
        'title': title,
        'description': description,
        'priority': priority.value,
        'category': category,
        'tags': tags,
        if (metadata != null) 'metadata': metadata,
      };

      Logger.http('POST /tickets', data: requestData);
      
      final response = await _dio.post('/tickets', data: requestData);

      if (response.statusCode == 201) {
        final ticketData = response.data['ticket'] as Map<String, dynamic>;
        Logger.http('Create ticket successful', data: {'ticket_id': ticketData['id']});
        return TicketModel.fromJson(ticketData);
      } else {
        throw ServerFailure(
          message: 'Failed to create ticket',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Create ticket error: ${error.message}');
      
      if (error.response?.statusCode == 401) {
        throw AuthFailure(message: 'Authentication required');
      }
      
      if (error.response?.statusCode == 422) {
        throw ValidationFailure(
          message: error.response?.data?['message'] ?? 'Invalid ticket data',
        );
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to create ticket',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected create ticket error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TicketModel> updateTicket({
    required String id,
    String? title,
    String? description,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    String? assignedAgentId,
    List<String>? tags,
    Map<String, dynamic>? metadata,
  }) async {
    try {
      final requestData = <String, dynamic>{};
      
      if (title != null) requestData['title'] = title;
      if (description != null) requestData['description'] = description;
      if (status != null) requestData['status'] = status.value;
      if (priority != null) requestData['priority'] = priority.value;
      if (category != null) requestData['category'] = category;
      if (assignedAgentId != null) requestData['assigned_agent_id'] = assignedAgentId;
      if (tags != null) requestData['tags'] = tags;
      if (metadata != null) requestData['metadata'] = metadata;

      Logger.http('PUT /tickets/$id', data: requestData);
      
      final response = await _dio.put('/tickets/$id', data: requestData);

      if (response.statusCode == 200) {
        final ticketData = response.data['ticket'] as Map<String, dynamic>;
        Logger.http('Update ticket successful', data: {'ticket_id': id});
        return TicketModel.fromJson(ticketData);
      } else {
        throw ServerFailure(
          message: 'Failed to update ticket',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Update ticket error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Ticket not found');
      }
      
      if (error.response?.statusCode == 403) {
        throw AuthFailure(message: 'Access denied to ticket');
      }
      
      if (error.response?.statusCode == 422) {
        throw ValidationFailure(
          message: error.response?.data?['message'] ?? 'Invalid ticket data',
        );
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to update ticket',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected update ticket error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> deleteTicket(String id) async {
    try {
      Logger.http('DELETE /tickets/$id');
      
      final response = await _dio.delete('/tickets/$id');

      if (response.statusCode == 200 || response.statusCode == 204) {
        Logger.http('Delete ticket successful', data: {'ticket_id': id});
      } else {
        throw ServerFailure(
          message: 'Failed to delete ticket',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Delete ticket error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Ticket not found');
      }
      
      if (error.response?.statusCode == 403) {
        throw AuthFailure(message: 'Access denied to ticket');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to delete ticket',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected delete ticket error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }
}
