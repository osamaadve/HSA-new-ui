import 'package:hive/hive.dart';

import '../models/tenant_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract tenant local data source
abstract class TenantLocalDataSource {
  Future<TenantModel?> getCachedTenant();
  Future<void> cacheTenant(TenantModel tenant);
  Future<void> clearCachedTenant();
  Future<List<TenantModel>> getCachedTenants();
  Future<void> cacheTenants(List<TenantModel> tenants);
}

/// Implementation of tenant local data source using Hive
class TenantLocalDataSourceImpl implements TenantLocalDataSource {
  final Box _box;
  
  static const String _currentTenantKey = 'current_tenant';
  static const String _tenantsKey = 'cached_tenants';

  TenantLocalDataSourceImpl(this._box);

  @override
  Future<TenantModel?> getCachedTenant() async {
    try {
      final tenantData = _box.get(_currentTenantKey);
      if (tenantData != null) {
        Logger.info('Retrieved cached tenant from local storage');
        return TenantModel.fromJson(Map<String, dynamic>.from(tenantData));
      }
      return null;
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached tenant: $error', stackTrace: stackTrace);
      return null;
    }
  }

  @override
  Future<void> cacheTenant(TenantModel tenant) async {
    try {
      await _box.put(_currentTenantKey, tenant.toJson());
      Logger.info('Cached tenant to local storage: ${tenant.id}');
    } catch (error, stackTrace) {
      Logger.error('Error caching tenant: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache tenant');
    }
  }

  @override
  Future<void> clearCachedTenant() async {
    try {
      await _box.delete(_currentTenantKey);
      Logger.info('Cleared cached tenant from local storage');
    } catch (error, stackTrace) {
      Logger.error('Error clearing cached tenant: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to clear cached tenant');
    }
  }

  @override
  Future<List<TenantModel>> getCachedTenants() async {
    try {
      final tenantsData = _box.get(_tenantsKey) as List<dynamic>?;
      if (tenantsData != null) {
        Logger.info('Retrieved cached tenants list from local storage');
        return tenantsData
            .map((data) => TenantModel.fromJson(Map<String, dynamic>.from(data)))
            .toList();
      }
      return [];
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached tenants: $error', stackTrace: stackTrace);
      return [];
    }
  }

  @override
  Future<void> cacheTenants(List<TenantModel> tenants) async {
    try {
      final tenantsJson = tenants.map((tenant) => tenant.toJson()).toList();
      await _box.put(_tenantsKey, tenantsJson);
      Logger.info('Cached tenants list to local storage: ${tenants.length} items');
    } catch (error, stackTrace) {
      Logger.error('Error caching tenants: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache tenants');
    }
  }
}
