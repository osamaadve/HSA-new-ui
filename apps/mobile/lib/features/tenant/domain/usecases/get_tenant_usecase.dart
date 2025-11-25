import 'package:dartz/dartz.dart';

import '../entities/tenant.dart';
import '../repositories/tenant_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for getting tenant information
class GetTenantUseCase implements UseCase<Tenant?, GetTenantParams> {
  final TenantRepository repository;

  GetTenantUseCase(this.repository);

  @override
  Future<Either<Failure, Tenant?>> call(GetTenantParams params) async {
    if (params.id != null) {
      return await repository.getTenantById(params.id!);
    } else if (params.domain != null) {
      return await repository.getTenantByDomain(params.domain!);
    } else {
      return await repository.getCurrentTenant();
    }
  }
}

/// Parameters for GetTenantUseCase
class GetTenantParams {
  final String? id;
  final String? domain;

  GetTenantParams({this.id, this.domain});
}
