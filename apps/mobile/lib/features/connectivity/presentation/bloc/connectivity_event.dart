part of 'connectivity_bloc.dart';

/// Base class for connectivity events
abstract class ConnectivityEvent extends Equatable {
  const ConnectivityEvent();

  @override
  List<Object?> get props => [];
}

/// Event to start connectivity monitoring
class ConnectivityStarted extends ConnectivityEvent {
  const ConnectivityStarted();
}

/// Event when connectivity changes
class ConnectivityChanged extends ConnectivityEvent {
  final ConnectivityResult result;

  const ConnectivityChanged({required this.result});

  @override
  List<Object> get props => [result];
}
