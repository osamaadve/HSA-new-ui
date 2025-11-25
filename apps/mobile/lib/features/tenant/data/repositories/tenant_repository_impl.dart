import 'package:dartz/dartz.dart';

import '../../domain/entities/tenant.dart';
import '../../domain/repositories/tenant_repository.dart';
import '../datasources/tenant_local_datasource.dart';
import '../datasources/tenant_remote_datasource.dart';
import '../models/tenant_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Implementation of TenantRepository
class TenantRepositoryImpl implements TenantRepository {
  final TenantLocalDataSource localDataSource;
  final TenantRemoteDataSource remoteDataSource;

  TenantRepositoryImpl({
    required this.localDataSource,
    required this.remoteDataSource,
  });

  @override
  Future<Either<Failure, List<Tenant>>> getTenants() async {
    try {
      Logger.info('Getting tenants list');
      
      // Try to get from cache first
      final cachedTenants = await localDataSource.getCachedTenants();
      if (cachedTenants.isNotEmpty) {
        Logger.info('Retrieved tenants from cache: ${cachedTenants.length}');
        return Right(cachedTenants);
      }

      // Get from remote
      final remoteTenants = await remoteDataSource.getTenants();
      
      // Cache the tenants
      await localDataSource.cacheTenants(remoteTenants);
      
      Logger.info('Retrieved tenants from remote: ${remoteTenants.length}');
      return Right(remoteTenants);
    } on Failure catch (failure) {
      Logger.error('Get tenants failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenants error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Tenant>> getTenantById(String id) async {
    try {
      Logger.info('Getting tenant by ID: $id');
      
      final tenantModel = await remoteDataSource.getTenantById(id);
      
      // Cache the tenant
      await localDataSource.cacheTenant(tenantModel);
      
      Logger.info('Retrieved tenant by ID: $id');
      return Right(tenantModel);
    } on Failure catch (failure) {
      Logger.error('Get tenant by ID failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenant by ID error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Tenant>> getTenantByDomain(String domain) async {
    try {
      Logger.info('Getting tenant by domain: $domain');
      
      final tenantModel = await remoteDataSource.getTenantByDomain(domain);
      
      // Cache the tenant
      await localDataSource.cacheTenant(tenantModel);
      
      Logger.info('Retrieved tenant by domain: $domain');
      return Right(tenantModel);
    } on Failure catch (failure) {
      Logger.error('Get tenant by domain failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenant by domain error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Tenant>> setupTenant(String domain) async {
    try {
      Logger.info('Setting up tenant: $domain');
      
      final tenantModel = await remoteDataSource.setupTenant(domain);
      
      // Cache the tenant
      await localDataSource.cacheTenant(tenantModel);
      
      Logger.info('Setup tenant successful: $domain');
      return Right(tenantModel);
    } on Failure catch (failure) {
      Logger.error('Setup tenant failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected setup tenant error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, Tenant?>> getCurrentTenant() async {
    try {
      Logger.info('Getting current tenant');
      
      final cachedTenant = await localDataSource.getCachedTenant();
      if (cachedTenant != null) {
        Logger.info('Retrieved current tenant from cache: ${cachedTenant.id}');
        return Right(cachedTenant);
      }

      Logger.info('No current tenant found');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get current tenant error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> switchTenant(Tenant tenant) async {
    try {
      Logger.info('Switching to tenant: ${tenant.id}');
      
      final tenantModel = TenantModel.fromEntity(tenant);
      await localDataSource.cacheTenant(tenantModel);
      
      Logger.info('Switch tenant successful: ${tenant.id}');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected switch tenant error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> clearCurrentTenant() async {
    try {
      Logger.info('Clearing current tenant');
      
      await localDataSource.clearCachedTenant();
      
      Logger.info('Clear current tenant successful');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected clear current tenant error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }
}
