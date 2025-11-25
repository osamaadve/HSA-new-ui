import 'package:connectivity_plus/connectivity_plus.dart';
import 'dart:async';

import '../../../../core/utils/logger.dart';

/// Abstract connectivity data source
abstract class ConnectivityDataSource {
  Future<ConnectivityResult> checkConnectivity();
  Stream<ConnectivityResult> get connectivityStream;
}

/// Implementation of connectivity data source using connectivity_plus
class ConnectivityDataSourceImpl implements ConnectivityDataSource {
  final Connectivity _connectivity;

  ConnectivityDataSourceImpl(this._connectivity);

  @override
  Future<ConnectivityResult> checkConnectivity() async {
    try {
      final result = await _connectivity.checkConnectivity();
      Logger.info('Connectivity check result: $result');
      return result;
    } catch (error, stackTrace) {
      Logger.error('Error checking connectivity: $error', stackTrace: stackTrace);
      return ConnectivityResult.none;
    }
  }

  @override
  Stream<ConnectivityResult> get connectivityStream {
    return _connectivity.onConnectivityChanged.handleError((error) {
      Logger.error('Error in connectivity stream: $error');
    });
  }
}
