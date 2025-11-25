import 'package:connectivity_plus/connectivity_plus.dart';

/// Abstract repository interface for connectivity management
abstract class ConnectivityRepository {
  /// Check current connectivity status
  Future<ConnectivityResult> checkConnectivity();

  /// Listen to connectivity changes
  Stream<ConnectivityResult> get connectivityStream;

  /// Check if device is currently connected
  Future<bool> isConnected();
}
