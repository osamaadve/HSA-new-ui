import 'package:dartz/dartz.dart';

import '../../domain/entities/ticket.dart';
import '../../domain/repositories/tickets_repository.dart';
import '../datasources/tickets_local_datasource.dart';
import '../datasources/tickets_remote_datasource.dart';
import '../models/ticket_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Implementation of TicketsRepository
class TicketsRepositoryImpl implements TicketsRepository {
  final TicketsLocalDataSource localDataSource;
  final TicketsRemoteDataSource remoteDataSource;

  TicketsRepositoryImpl({
    required this.localDataSource,
    required this.remoteDataSource,
  });

  @override
  Future<Either<Failure, List<Ticket>>> getTickets({
    int page = 1,
    int limit = 20,
    String? search,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    bool forceRefresh = false,
  }) async {
    try {
      Logger.info('Getting tickets: page=$page, limit=$limit, search=$search');
      
      // Try to get from cache first if not forcing refresh
      if (!forceRefresh && page == 1) {
        final cachedTickets = await localDataSource.getCachedTickets();
        if (cachedTickets.isNotEmpty) {
          Logger.info('Retrieved tickets from cache: ${cachedTickets.length}');
          return Right(cachedTickets);
        }
      }

      // Get from remote
      final remoteTickets = await remoteDataSource.getTickets(
        page: page,
        limit: limit,
        search: search,
        status: status,
        priority: priority,
        category: category,
      );
      
      // Cache the tickets if it's the first page
      if (page == 1) {
        await localDataSource.cacheTickets(remoteTickets);
      }
      
      Logger.info('Retrieved tickets from remote: ${remoteTickets.length}');
      return Right(remoteTickets);
    } on Failure catch (failure) {
      Logger.error('Get tickets failed: ${failure.message}');
      
      // Return cached data if available on network failure
      if (failure is NetworkFailure) {
        final cachedTickets = await localDataSource.getCachedTickets();
        if (cachedTickets.isNotEmpty) {
          Logger.info('Returning cached tickets due to network failure');
          return Right(cachedTickets);
        }
      }
      
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tickets error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Ticket>> getTicketById(String id) async {
    try {
      Logger.info('Getting ticket by ID: $id');
      
      // Try to get from cache first
      final cachedTicket = await localDataSource.getCachedTicket(id);
      if (cachedTicket != null) {
        Logger.info('Retrieved ticket from cache: $id');
        return Right(cachedTicket);
      }

      // Get from remote
      final remoteTicket = await remoteDataSource.getTicketById(id);
      
      // Cache the ticket
      await localDataSource.cacheTicket(remoteTicket);
      
      Logger.info('Retrieved ticket from remote: $id');
      return Right(remoteTicket);
    } on Failure catch (failure) {
      Logger.error('Get ticket by ID failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get ticket by ID error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Ticket>> createTicket({
    required String title,
    required String description,
    required TicketPriority priority,
    required String category,
    List<String> tags = const [],
    Map<String, dynamic>? metadata,
  }) async {
    try {
      Logger.info('Creating ticket: $title');
      
      final newTicket = await remoteDataSource.createTicket(
        title: title,
        description: description,
        priority: priority,
        category: category,
        tags: tags,
        metadata: metadata,
      );
      
      // Cache the new ticket
      await localDataSource.cacheTicket(newTicket);
      
      Logger.info('Created ticket: ${newTicket.id}');
      return Right(newTicket);
    } on Failure catch (failure) {
      Logger.error('Create ticket failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected create ticket error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Ticket>> updateTicket({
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
      Logger.info('Updating ticket: $id');
      
      final updatedTicket = await remoteDataSource.updateTicket(
        id: id,
        title: title,
        description: description,
        status: status,
        priority: priority,
        category: category,
        assignedAgentId: assignedAgentId,
        tags: tags,
        metadata: metadata,
      );
      
      // Cache the updated ticket
      await localDataSource.cacheTicket(updatedTicket);
      
      Logger.info('Updated ticket: $id');
      return Right(updatedTicket);
    } on Failure catch (failure) {
      Logger.error('Update ticket failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected update ticket error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> deleteTicket(String id) async {
    try {
      Logger.info('Deleting ticket: $id');
      
      await remoteDataSource.deleteTicket(id);
      
      // Remove from cache
      await localDataSource.removeCachedTicket(id);
      
      Logger.info('Deleted ticket: $id');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Delete ticket failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected delete ticket error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }
}
