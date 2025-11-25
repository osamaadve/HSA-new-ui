import 'package:dartz/dartz.dart';

import '../entities/tenant.dart';
import '../../../../core/error/failure.dart';

/// Abstract repository interface for tenant management
abstract class TenantRepository {
  /// Get list of available tenants
  Future<Either<Failure, List<Tenant>>> getTenants();

  /// Get tenant by ID
  Future<Either<Failure, Tenant>> getTenantById(String id);

  /// Get tenant by domain
  Future<Either<Failure, Tenant>> getTenantByDomain(String domain);

  /// Setup tenant for current session
  Future<Either<Failure, Tenant>> setupTenant(String domain);

  /// Get current active tenant
  Future<Either<Failure, Tenant?>> getCurrentTenant();

  /// Switch to a different tenant
  Future<Either<Failure, void>> switchTenant(Tenant tenant);

  /// Clear current tenant
  Future<Either<Failure, void>> clearCurrentTenant();
}
