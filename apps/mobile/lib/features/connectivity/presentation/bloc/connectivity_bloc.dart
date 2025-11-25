import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'dart:async';

import '../../domain/repositories/connectivity_repository.dart';
import '../../../../core/utils/logger.dart';

part 'connectivity_event.dart';
part 'connectivity_state.dart';

/// BLoC for managing network connectivity
class ConnectivityBloc extends Bloc<ConnectivityEvent, ConnectivityState> {
  final ConnectivityRepository repository;
  StreamSubscription<ConnectivityResult>? _connectivitySubscription;

  ConnectivityBloc({required this.repository}) 
      : super(ConnectivityInitial()) {
    
    on<ConnectivityStarted>(_onConnectivityStarted);
    on<ConnectivityChanged>(_onConnectivityChanged);
  }

  /// Handle connectivity monitoring start
  Future<void> _onConnectivityStarted(
    ConnectivityStarted event,
    Emitter<ConnectivityState> emit,
  ) async {
    try {
      Logger.info('Starting connectivity monitoring');
      
      // Check initial connectivity
      final result = await repository.checkConnectivity();
      emit(ConnectivityConnected(connectionType: result));
      
      // Listen to connectivity changes
      _connectivitySubscription = repository.connectivityStream.listen(
        (result) {
          add(ConnectivityChanged(result: result));
        },
      );
    } catch (error) {
      Logger.error('Error starting connectivity monitoring: $error');
      emit(const ConnectivityError(message: 'Failed to start connectivity monitoring'));
    }
  }

  /// Handle connectivity change
  Future<void> _onConnectivityChanged(
    ConnectivityChanged event,
    Emitter<ConnectivityState> emit,
  ) async {
    try {
      Logger.bloc('ConnectivityBloc', 'ConnectivityChanged', state: event.result.toString());
      
      switch (event.result) {
        case ConnectivityResult.wifi:
        case ConnectivityResult.mobile:
        case ConnectivityResult.ethernet:
          emit(ConnectivityConnected(connectionType: event.result));
          break;
        case ConnectivityResult.none:
          emit(ConnectivityDisconnected());
          break;
        case ConnectivityResult.bluetooth:
        case ConnectivityResult.vpn:
        case ConnectivityResult.other:
          // Treat these as connected for now
          emit(ConnectivityConnected(connectionType: event.result));
          break;
      }
    } catch (error, stackTrace) {
      Logger.error('Error handling connectivity change: $error', stackTrace: stackTrace);
    }
  }

  @override
  Future<void> close() {
    _connectivitySubscription?.cancel();
    return super.close();
  }
}
