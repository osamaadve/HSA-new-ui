import 'package:dartz/dartz.dart';

import '../entities/tenant.dart';
import '../repositories/tenant_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for setting up a tenant
class SetupTenantUseCase implements UseCase<Tenant, SetupTenantParams> {
  final TenantRepository repository;

  SetupTenantUseCase(this.repository);

  @override
  Future<Either<Failure, Tenant>> call(SetupTenantParams params) async {
    return await repository.setupTenant(params.domain);
  }
}

/// Parameters for SetupTenantUseCase
class SetupTenantParams {
  final String domain;

  SetupTenantParams({required this.domain});
}
