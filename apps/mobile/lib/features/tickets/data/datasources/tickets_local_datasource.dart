import 'package:hive/hive.dart';

import '../models/ticket_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract tickets local data source
abstract class TicketsLocalDataSource {
  Future<List<TicketModel>> getCachedTickets();
  Future<void> cacheTickets(List<TicketModel> tickets);
  Future<TicketModel?> getCachedTicket(String id);
  Future<void> cacheTicket(TicketModel ticket);
  Future<void> clearCachedTickets();
  Future<void> removeCachedTicket(String id);
}

/// Implementation of tickets local data source using Hive
class TicketsLocalDataSourceImpl implements TicketsLocalDataSource {
  final Box _box;
  
  static const String _ticketsKey = 'cached_tickets';
  static const String _ticketPrefix = 'ticket_';

  TicketsLocalDataSourceImpl(this._box);

  @override
  Future<List<TicketModel>> getCachedTickets() async {
    try {
      final ticketsData = _box.get(_ticketsKey) as List<dynamic>?;
      if (ticketsData != null) {
        Logger.info('Retrieved cached tickets from local storage: ${ticketsData.length}');
        return ticketsData
            .map((data) => TicketModel.fromJson(Map<String, dynamic>.from(data)))
            .toList();
      }
      return [];
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached tickets: $error', stackTrace: stackTrace);
      return [];
    }
  }

  @override
  Future<void> cacheTickets(List<TicketModel> tickets) async {
    try {
      final ticketsJson = tickets.map((ticket) => ticket.toJson()).toList();
      await _box.put(_ticketsKey, ticketsJson);
      
      // Also cache individual tickets for quick access
      for (final ticket in tickets) {
        await _box.put('$_ticketPrefix${ticket.id}', ticket.toJson());
      }
      
      Logger.info('Cached tickets to local storage: ${tickets.length} items');
    } catch (error, stackTrace) {
      Logger.error('Error caching tickets: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache tickets');
    }
  }

  @override
  Future<TicketModel?> getCachedTicket(String id) async {
    try {
      final ticketData = _box.get('$_ticketPrefix$id');
      if (ticketData != null) {
        Logger.info('Retrieved cached ticket from local storage: $id');
        return TicketModel.fromJson(Map<String, dynamic>.from(ticketData));
      }
      return null;
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached ticket: $error', stackTrace: stackTrace);
      return null;
    }
  }

  @override
  Future<void> cacheTicket(TicketModel ticket) async {
    try {
      await _box.put('$_ticketPrefix${ticket.id}', ticket.toJson());
      
      // Update the tickets list cache as well
      final cachedTickets = await getCachedTickets();
      final updatedTickets = cachedTickets.where((t) => t.id != ticket.id).toList();
      updatedTickets.add(ticket);
      
      final ticketsJson = updatedTickets.map((t) => t.toJson()).toList();
      await _box.put(_ticketsKey, ticketsJson);
      
      Logger.info('Cached ticket to local storage: ${ticket.id}');
    } catch (error, stackTrace) {
      Logger.error('Error caching ticket: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache ticket');
    }
  }

  @override
  Future<void> clearCachedTickets() async {
    try {
      await _box.delete(_ticketsKey);
      
      // Clear individual ticket caches
      final keys = _box.keys.where((key) => key.toString().startsWith(_ticketPrefix));
      for (final key in keys) {
        await _box.delete(key);
      }
      
      Logger.info('Cleared cached tickets from local storage');
    } catch (error, stackTrace) {
      Logger.error('Error clearing cached tickets: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to clear cached tickets');
    }
  }

  @override
  Future<void> removeCachedTicket(String id) async {
    try {
      await _box.delete('$_ticketPrefix$id');
      
      // Update the tickets list cache as well
      final cachedTickets = await getCachedTickets();
      final updatedTickets = cachedTickets.where((t) => t.id != id).toList();
      
      final ticketsJson = updatedTickets.map((t) => t.toJson()).toList();
      await _box.put(_ticketsKey, ticketsJson);
      
      Logger.info('Removed cached ticket from local storage: $id');
    } catch (error, stackTrace) {
      Logger.error('Error removing cached ticket: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to remove cached ticket');
    }
  }
}
