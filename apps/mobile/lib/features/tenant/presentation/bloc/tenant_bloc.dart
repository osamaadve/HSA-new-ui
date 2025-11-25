import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter/material.dart';

import '../../domain/entities/tenant.dart';
import '../../domain/usecases/setup_tenant_usecase.dart';
import '../../domain/usecases/get_tenant_usecase.dart';

part 'tenant_event.dart';
part 'tenant_state.dart';

/// BLoC for managing tenant information
class TenantBloc extends Bloc<TenantEvent, TenantState> {
  final SetupTenantUseCase setupTenantUseCase;
  final GetTenantUseCase getTenantUseCase;

  TenantBloc({
    required this.setupTenantUseCase,
    required this.getTenantUseCase,
  }) : super(TenantInitial()) {
    on<TenantLoadRequested>(_onLoadRequested);
    on<TenantSwitchRequested>(_onSwitchRequested);
  }

  /// Handle tenant load
  Future<void> _onLoadRequested(
    TenantLoadRequested event,
    Emitter<TenantState> emit,
  ) async {
    try {
      emit(TenantLoading());
      
      // Simulate API call
      await Future.delayed(const Duration(milliseconds: 500));
      
      // Demo tenants
      final demoTenants = [
        Tenant(
          id: '1',
          name: 'Acme Corp',
          domain: 'acme.com',
          subdomain: 'acme',
          logo: 'https://example.com/acme-logo.png',
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        ),
      ];
      
      emit(TenantLoaded(tenant: demoTenants.first));
    } catch (error) {
      emit(TenantError(message: 'Failed to load tenant'));
    }
  }

  /// Handle tenant switch
  Future<void> _onSwitchRequested(
    TenantSwitchRequested event,
    Emitter<TenantState> emit,
  ) async {
    try {
      emit(TenantLoading());
      
      // Simulate API call
      await Future.delayed(const Duration(seconds: 1));
      
      emit(TenantLoaded(tenant: event.tenant));
    } catch (error) {
      emit(TenantError(message: 'Failed to switch tenant'));
    }
  }
}

