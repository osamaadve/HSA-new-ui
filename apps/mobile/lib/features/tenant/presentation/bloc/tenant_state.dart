part of 'tenant_bloc.dart';

/// Base class for tenant states
abstract class TenantState extends Equatable {
  const TenantState();

  @override
  List<Object?> get props => [];
}

/// Initial state
class TenantInitial extends TenantState {
  const TenantInitial();
}

/// Loading state
class TenantLoading extends TenantState {
  const TenantLoading();
}

/// Loaded state with tenant information
class TenantLoaded extends TenantState {
  final Tenant tenant;

  const TenantLoaded({required this.tenant});

  @override
  List<Object> get props => [tenant];
}

/// Error state
class TenantError extends TenantState {
  final String message;

  const TenantError({required this.message});

  @override
  List<Object> get props => [message];
}
