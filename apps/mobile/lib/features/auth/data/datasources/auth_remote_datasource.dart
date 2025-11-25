import 'package:dio/dio.dart';
import 'package:dartz/dartz.dart';

import '../models/user_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';
import '../../../../core/config/app_config.dart';

/// Abstract auth remote data source
abstract class AuthRemoteDataSource {
  Future<UserModel> login({
    required String email,
    required String password,
    String? tenantDomain,
  });
  
  Future<void> logout();
  
  Future<UserModel?> getCurrentUser();
  
  Future<UserModel> register({
    required String email,
    required String password,
    required String name,
    String? tenantDomain,
  });
  
  Future<void> resetPassword({required String email});
  
  Future<void> refreshToken();
  
  Future<UserModel> updateProfile({
    String? name,
    String? phone,
    String? avatarUrl,
  });
}

/// Implementation of auth remote data source using Dio
class AuthRemoteDataSourceImpl implements AuthRemoteDataSource {
  final Dio _dio;

  AuthRemoteDataSourceImpl(this._dio);

  @override
  Future<UserModel> login({
    required String email,
    required String password,
    String? tenantDomain,
  }) async {
    try {
      Logger.http('POST /auth/login', data: {'email': email, 'tenant': tenantDomain});
      
      final response = await _dio.post(
        '/auth/login',
        data: {
          'email': email,
          'password': password,
          if (tenantDomain != null) 'tenant_domain': tenantDomain,
        },
      );

      if (response.statusCode == 200) {
        final userData = response.data['user'] as Map<String, dynamic>;
        Logger.http('Login successful', data: {'user_id': userData['id']});
        return UserModel.fromJson(userData);
      } else {
        throw ServerFailure(
          message: 'Login failed',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Login error: ${error.message}');
      
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout) {
        throw NetworkFailure(message: 'Connection timeout');
      }
      
      if (error.response?.statusCode == 401) {
        throw AuthFailure(message: 'Invalid email or password');
      }
      
      if (error.response?.statusCode == 404) {
        throw AuthFailure(message: 'Tenant not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Login failed',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected login error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> logout() async {
    try {
      Logger.http('POST /auth/logout');
      
      await _dio.post('/auth/logout');
      Logger.http('Logout successful');
    } on DioException catch (error) {
      Logger.error('Logout error: ${error.message}');
      // Don't throw error for logout - continue anyway
    } catch (error, stackTrace) {
      Logger.error('Unexpected logout error: $error', stackTrace: stackTrace);
      // Don't throw error for logout - continue anyway
    }
  }

  @override
  Future<UserModel?> getCurrentUser() async {
    try {
      Logger.http('GET /auth/me');
      
      final response = await _dio.get('/auth/me');

      if (response.statusCode == 200) {
        final userData = response.data['user'] as Map<String, dynamic>;
        Logger.http('Get current user successful', data: {'user_id': userData['id']});
        return UserModel.fromJson(userData);
      }
      
      return null;
    } on DioException catch (error) {
      Logger.error('Get current user error: ${error.message}');
      
      if (error.response?.statusCode == 401) {
        return null; // User not authenticated
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to get current user',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected get current user error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<UserModel> register({
    required String email,
    required String password,
    required String name,
    String? tenantDomain,
  }) async {
    try {
      Logger.http('POST /auth/register', data: {'email': email, 'name': name});
      
      final response = await _dio.post(
        '/auth/register',
        data: {
          'email': email,
          'password': password,
          'name': name,
          if (tenantDomain != null) 'tenant_domain': tenantDomain,
        },
      );

      if (response.statusCode == 201) {
        final userData = response.data['user'] as Map<String, dynamic>;
        Logger.http('Registration successful', data: {'user_id': userData['id']});
        return UserModel.fromJson(userData);
      } else {
        throw ServerFailure(
          message: 'Registration failed',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Registration error: ${error.message}');
      
      if (error.response?.statusCode == 409) {
        throw ValidationFailure(message: 'Email already exists');
      }
      
      if (error.response?.statusCode == 422) {
        throw ValidationFailure(
          message: error.response?.data?['message'] ?? 'Invalid input data',
        );
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Registration failed',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected registration error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> resetPassword({required String email}) async {
    try {
      Logger.http('POST /auth/reset-password', data: {'email': email});
      
      await _dio.post(
        '/auth/reset-password',
        data: {'email': email},
      );
      
      Logger.http('Password reset email sent');
    } on DioException catch (error) {
      Logger.error('Reset password error: ${error.message}');
      
      if (error.response?.statusCode == 404) {
        throw ValidationFailure(message: 'Email not found');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to reset password',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected reset password error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<void> refreshToken() async {
    try {
      Logger.http('POST /auth/refresh');
      
      await _dio.post('/auth/refresh');
      Logger.http('Token refresh successful');
    } on DioException catch (error) {
      Logger.error('Token refresh error: ${error.message}');
      
      if (error.response?.statusCode == 401) {
        throw AuthFailure(message: 'Invalid refresh token');
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Failed to refresh token',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected token refresh error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }

  @override
  Future<UserModel> updateProfile({
    String? name,
    String? phone,
    String? avatarUrl,
  }) async {
    try {
      Logger.http('PUT /auth/profile', data: {'name': name, 'phone': phone});
      
      final response = await _dio.put(
        '/auth/profile',
        data: {
          if (name != null) 'name': name,
          if (phone != null) 'phone': phone,
          if (avatarUrl != null) 'avatar_url': avatarUrl,
        },
      );

      if (response.statusCode == 200) {
        final userData = response.data['user'] as Map<String, dynamic>;
        Logger.http('Profile update successful', data: {'user_id': userData['id']});
        return UserModel.fromJson(userData);
      } else {
        throw ServerFailure(
          message: 'Profile update failed',
          code: response.statusCode,
        );
      }
    } on DioException catch (error) {
      Logger.error('Profile update error: ${error.message}');
      
      if (error.response?.statusCode == 401) {
        throw AuthFailure(message: 'Authentication required');
      }
      
      if (error.response?.statusCode == 422) {
        throw ValidationFailure(
          message: error.response?.data?['message'] ?? 'Invalid input data',
        );
      }
      
      throw ServerFailure(
        message: error.response?.data?['message'] ?? 'Profile update failed',
        code: error.response?.statusCode,
      );
    } catch (error, stackTrace) {
      Logger.error('Unexpected profile update error: $error', stackTrace: stackTrace);
      throw UnknownFailure(message: 'An unexpected error occurred');
    }
  }
}
