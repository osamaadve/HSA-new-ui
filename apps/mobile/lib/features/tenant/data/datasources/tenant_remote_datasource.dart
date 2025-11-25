import 'package:dio/dio.dart';

import '../models/tenant_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract tenant remote data source
abstract class TenantRemoteDataSource {
  Future<List<TenantModel>> getTenants();
  Future<TenantModel> getTenantById(String id);
  Future<TenantModel> getTenantByDomain(String domain);
  Future<TenantModel> setupTenant(String domain);
}

/// Implementation of tenant remote data source using Dio
class TenantRemoteDataSourceImpl implements TenantRemoteDataSource {
  final Dio _dio;

  TenantRemoteDataSourceImpl(this._dio);

  @override
  Future<List<TenantModel>> getTenants() async {
    try {
      Logger.http('GET /tenants');
      
      final response = await _dio.get('/tenants');

      if (response.statusCode == 200) {
        final tenantsData = response.data['tenants'] as List<dynamic>;
        Logger.http('Get tenants successful', data: {'count': tenantsData.length});
        
        return tenantsData
            .map((data) => TenantModel.fromJson(data as Map<String, dynamic>))
            .toList();
      } else {
        throw ServerFailure(
          message: 'Failed to get tenants',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get tenants error: ${error.message}');
      
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout) {
        throw NetworkFailure(message: 'Connection timeout');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get tenants',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenants error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TenantModel> getTenantById(String id) async {
    try {
      Logger.http('GET /tenants/$id');
      
      final response = await _dio.get('/tenants/$id');

      if (response.statusCode == 200) {
        final tenantData = response.data['tenant'] as Map<String, dynamic>;
        Logger.http('Get tenant by ID successful', data: {'tenant_id': id});
        return TenantModel.fromJson(tenantData);
      } else {
        throw ServerFailure(
          message: 'Failed to get tenant',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get tenant by ID error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Tenant not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get tenant',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenant by ID error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TenantModel> getTenantByDomain(String domain) async {
    try {
      Logger.http('GET /tenants/domain/$domain');
      
      final response = await _dio.get('/tenants/domain/$domain');

      if (response.statusCode == 200) {
        final tenantData = response.data['tenant'] as Map<String, dynamic>;
        Logger.http('Get tenant by domain successful', data: {'domain': domain});
        return TenantModel.fromJson(tenantData);
      } else {
        throw ServerFailure(
          message: 'Failed to get tenant',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Get tenant by domain error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Tenant not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get tenant',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get tenant by domain error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<TenantModel> setupTenant(String domain) async {
    try {
      Logger.http('POST /tenants/setup', data: {'domain': domain});
      
      final response = await _dio.post(
        '/tenants/setup',
        data: {'domain': domain},
      );

      if (response.statusCode == 200) {
        final tenantData = response.data['tenant'] as Map<String, dynamic>;
        Logger.http('Setup tenant successful', data: {'domain': domain});
        return TenantModel.fromJson(tenantData);
      } else {
        throw ServerFailure(
          message: 'Failed to setup tenant',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Setup tenant error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw NotFoundFailure(message: 'Tenant not found');
      }
      
      if (error.response?.statusCode == 403) {
        throw AuthFailure(message: 'Access denied to tenant');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to setup tenant',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected setup tenant error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }
}
