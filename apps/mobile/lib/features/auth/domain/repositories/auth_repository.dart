import 'package:dartz/dartz.dart';

import '../entities/user.dart';
import '../../../../core/error/failure.dart';

/// Abstract repository interface for authentication
abstract class AuthRepository {
  /// Login user with email and password
  Future<Either<Failure, User>> login({
    required String email,
    required String password,
    String? tenantDomain,
  });

  /// Logout current user
  Future<Either<Failure, void>> logout();

  /// Get current authenticated user
  Future<Either<Failure, User?>> getCurrentUser();

  /// Register new user
  Future<Either<Failure, User>> register({
    required String email,
    required String password,
    required String name,
    String? tenantDomain,
  });

  /// Reset password
  Future<Either<Failure, void>> resetPassword({
    required String email,
  });

  /// Refresh authentication token
  Future<Either<Failure, void>> refreshToken();

  /// Check if user is authenticated
  Future<bool> isAuthenticated();

  /// Update user profile
  Future<Either<Failure, User>> updateProfile({
    String? name,
    String? phone,
    String? avatarUrl,
  });

  /// Change password
  Future<Either<Failure, void>> changePassword({
    required String currentPassword,
    required String newPassword,
  });

  /// Enable/disable two-factor authentication
  Future<Either<Failure, void>> toggleTwoFactorAuth({
    required bool enabled,
  });

  /// Verify two-factor authentication code
  Future<Either<Failure, void>> verifyTwoFactorCode({
    required String code,
  });

  /// Listen to authentication state changes
  Stream<User?> get authStateChanges;
}
