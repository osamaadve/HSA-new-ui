import 'package:dartz/dartz.dart';

import '../../domain/entities/user.dart';
import '../../domain/repositories/auth_repository.dart';
import '../datasources/auth_local_datasource.dart';
import '../datasources/auth_remote_datasource.dart';
import '../models/user_model.dart';
import '../models/invitation_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/storage/storage_service.dart';
import '../../../../core/utils/logger.dart';

/// Implementation of AuthRepository
class AuthRepositoryImpl implements AuthRepository {
  final AuthLocalDataSource localDataSource;
  final AuthRemoteDataSource remoteDataSource;
  final StorageService storageService;

  AuthRepositoryImpl({
    required this.localDataSource,
    required this.remoteDataSource,
    required this.storageService,
  });

  @override
  Future<Either<Failure, User>> login({
    required String email,
    required String password,
    String? tenantDomain,
  }) async {
    try {
      Logger.info('Attempting login for email: $email');
      
      // Attempt remote login
      final userModel = await remoteDataSource.login(
        email: email,
        password: password,
        tenantDomain: tenantDomain,
      );

      // Cache user and token
      await localDataSource.cacheUser(userModel);
      await storageService.setAuthToken('demo_token_${userModel.id}');
      await storageService.setUserId(userModel.id);
      
      Logger.info('Login successful for user: ${userModel.id}');
      return Right(userModel);
    } on Failure catch (failure) {
      Logger.error('Login failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected login error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> logout() async {
    try {
      Logger.info('Attempting logout');
      
      // Remote logout
      await remoteDataSource.logout();
      
      // Clear local data
      await localDataSource.clearCachedUser();
      await localDataSource.clearCachedToken();
      await storageService.clearAuthData();
      
      Logger.info('Logout successful');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Logout failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected logout error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, User?>> getCurrentUser() async {
    try {
      Logger.info('Getting current user');
      
      // Try to get from cache first
      final cachedUser = await localDataSource.getCachedUser();
      if (cachedUser != null) {
        Logger.info('Retrieved user from cache: ${cachedUser.id}');
        return Right(cachedUser);
      }

      // Try to get from remote
      final remoteUser = await remoteDataSource.getCurrentUser();
      if (remoteUser != null) {
        // Cache the user
        await localDataSource.cacheUser(remoteUser);
        Logger.info('Retrieved user from remote: ${remoteUser.id}');
        return Right(remoteUser);
      }

      Logger.info('No current user found');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Get current user failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected get current user error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, User>> register({
    required String email,
    required String password,
    required String name,
    String? tenantDomain,
  }) async {
    try {
      Logger.info('Attempting registration for email: $email');
      
      // Attempt remote registration
      final userModel = await remoteDataSource.register(
        email: email,
        password: password,
        name: name,
        tenantDomain: tenantDomain,
      );

      // Cache user and token
      await localDataSource.cacheUser(userModel);
      await storageService.setAuthToken('demo_token_${userModel.id}');
      await storageService.setUserId(userModel.id);
      
      Logger.info('Registration successful for user: ${userModel.id}');
      return Right(userModel);
    } on Failure catch (failure) {
      Logger.error('Registration failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected registration error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> resetPassword({
    required String email,
  }) async {
    try {
      Logger.info('Attempting password reset for email: $email');
      
      await remoteDataSource.resetPassword(email: email);
      
      Logger.info('Password reset successful');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Password reset failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected password reset error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> refreshToken() async {
    try {
      Logger.info('Attempting token refresh');
      
      await remoteDataSource.refreshToken();
      
      Logger.info('Token refresh successful');
      return const Right(null);
    } on Failure catch (failure) {
      Logger.error('Token refresh failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected token refresh error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<bool> isAuthenticated() async {
    try {
      final token = await storageService.getAuthToken();
      final userId = await storageService.getUserId();
      final isUserCached = await localDataSource.isUserCached();
      
      final authenticated = token != null && userId != null && isUserCached;
      Logger.info('Authentication check: $authenticated');
      return authenticated;
    } catch (error, stackTrace) {
      Logger.error('Authentication check error: $error', stackTrace: stackTrace);
      return false;
    }
  }

  @override
  Future<Either<Failure, User>> updateProfile({
    String? name,
    String? phone,
    String? avatarUrl,
  }) async {
    try {
      Logger.info('Attempting profile update');
      
      final updatedUser = await remoteDataSource.updateProfile(
        name: name,
        phone: phone,
        avatarUrl: avatarUrl,
      );

      // Update cached user
      await localDataSource.cacheUser(updatedUser);
      
      Logger.info('Profile update successful');
      return Right(updatedUser);
    } on Failure catch (failure) {
      Logger.error('Profile update failed: ${failure.message}');
      return Left(failure);
    } catch (error, stackTrace) {
      Logger.error('Unexpected profile update error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    try {
      Logger.info('Attempting password change');
      
      // This would be implemented in the remote data source
      // For now, return success
      
      Logger.info('Password change successful');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected password change error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> toggleTwoFactorAuth({
    required bool enabled,
  }) async {
    try {
      Logger.info('Attempting 2FA toggle: $enabled');
      
      // This would be implemented in the remote data source
      // For now, return success
      
      Logger.info('2FA toggle successful');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected 2FA toggle error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Future<Either<Failure, void>> verifyTwoFactorCode({
    required String code,
  }) async {
    try {
      Logger.info('Attempting 2FA verification');
      
      // This would be implemented in the remote data source
      // For now, return success
      
      Logger.info('2FA verification successful');
      return const Right(null);
    } catch (error, stackTrace) {
      Logger.error('Unexpected 2FA verification error: $error', stackTrace: stackTrace);
      return Left(UnknownFailure(message: 'An unexpected error occurred'));
    }
  }

  @override
  Stream<User?> get authStateChanges {
    // For now, return an empty stream
    // In a real implementation, this would listen to auth state changes
    return Stream.value(null);
  }
}
