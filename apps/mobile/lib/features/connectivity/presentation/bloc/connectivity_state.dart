part of 'connectivity_bloc.dart';

/// Base class for connectivity states
abstract class ConnectivityState extends Equatable {
  const ConnectivityState();

  @override
  List<Object?> get props => [];
}

/// Initial state
class ConnectivityInitial extends ConnectivityState {
  const ConnectivityInitial();
}

/// Connected state
class ConnectivityConnected extends ConnectivityState {
  final ConnectivityResult connectionType;

  const ConnectivityConnected({required this.connectionType});

  @override
  List<Object> get props => [connectionType];
}

/// Disconnected state
class ConnectivityDisconnected extends ConnectivityState {
  const ConnectivityDisconnected();
}

/// Error state
class ConnectivityError extends ConnectivityState {
  final String message;

  const ConnectivityError({required this.message});

  @override
  List<Object> get props => [message];
}
