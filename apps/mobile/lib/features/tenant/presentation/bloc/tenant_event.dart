part of 'tenant_bloc.dart';

/// Base class for tenant events
abstract class TenantEvent extends Equatable {
  const TenantEvent();

  @override
  List<Object?> get props => [];
}

/// Event to load tenant information
class TenantLoadRequested extends TenantEvent {
  final String? tenantDomain;

  const TenantLoadRequested({this.tenantDomain});

  @override
  List<Object?> get props => [tenantDomain];
}

/// Event to switch tenant
class TenantSwitchRequested extends TenantEvent {
  final Tenant tenant;

  const TenantSwitchRequested({required this.tenant});

  @override
  List<Object> get props => [tenant];
}
