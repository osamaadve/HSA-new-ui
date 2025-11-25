import 'package:connectivity_plus/connectivity_plus.dart';

import '../../domain/repositories/connectivity_repository.dart';
import '../datasources/connectivity_datasource.dart';
import '../../../../core/utils/logger.dart';

/// Implementation of ConnectivityRepository
class ConnectivityRepositoryImpl implements ConnectivityRepository {
  final ConnectivityDataSource dataSource;

  ConnectivityRepositoryImpl({required this.dataSource});

  @override
  Future<ConnectivityResult> checkConnectivity() async {
    try {
      Logger.info('Checking connectivity status');
      
      final result = await dataSource.checkConnectivity();
      
      Logger.info('Connectivity status: $result');
      return result;
    } catch (error, stackTrace) {
      Logger.error('Error checking connectivity: $error', stackTrace: stackTrace);
      return ConnectivityResult.none;
    }
  }

  @override
  Stream<ConnectivityResult> get connectivityStream {
    return dataSource.connectivityStream;
  }

  @override
  Future<bool> isConnected() async {
    try {
      final result = await checkConnectivity();
      
      final connected = result != ConnectivityResult.none;
      Logger.info('Device is connected: $connected');
      return connected;
    } catch (error, stackTrace) {
      Logger.error('Error checking if connected: $error', stackTrace: stackTrace);
      return false;
    }
  }
}
