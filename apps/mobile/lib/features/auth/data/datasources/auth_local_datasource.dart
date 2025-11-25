import 'package:hive/hive.dart';
import 'package:dartz/dartz.dart';

import '../../domain/entities/user.dart';
import '../models/user_model.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/logger.dart';

/// Abstract auth local data source
abstract class AuthLocalDataSource {
  Future<UserModel?> getCachedUser();
  Future<void> cacheUser(UserModel user);
  Future<void> clearCachedUser();
  Future<String?> getCachedToken();
  Future<void> cacheToken(String token);
  Future<void> clearCachedToken();
  Future<bool> isUserCached();
}

/// Implementation of auth local data source using Hive
class AuthLocalDataSourceImpl implements AuthLocalDataSource {
  final Box _box;
  
  static const String _userKey = 'cached_user';
  static const String _tokenKey = 'auth_token';

  AuthLocalDataSourceImpl(this._box);

  @override
  Future<UserModel?> getCachedUser() async {
    try {
      final userData = _box.get(_userKey);
      if (userData != null) {
        Logger.info('Retrieved cached user from local storage');
        return UserModel.fromJson(Map<String, dynamic>.from(userData));
      }
      return null;
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached user: $error', stackTrace: stackTrace);
      return null;
    }
  }

  @override
  Future<void> cacheUser(UserModel user) async {
    try {
      await _box.put(_userKey, user.toJson());
      Logger.info('Cached user to local storage');
    } catch (error, stackTrace) {
      Logger.error('Error caching user: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache user');
    }
  }

  @override
  Future<void> clearCachedUser() async {
    try {
      await _box.delete(_userKey);
      Logger.info('Cleared cached user from local storage');
    } catch (error, stackTrace) {
      Logger.error('Error clearing cached user: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to clear cached user');
    }
  }

  @override
  Future<String?> getCachedToken() async {
    try {
      final token = _box.get(_tokenKey) as String?;
      if (token != null) {
        Logger.info('Retrieved cached token from local storage');
      }
      return token;
    } catch (error, stackTrace) {
      Logger.error('Error retrieving cached token: $error', stackTrace: stackTrace);
      return null;
    }
  }

  @override
  Future<void> cacheToken(String token) async {
    try {
      await _box.put(_tokenKey, token);
      Logger.info('Cached token to local storage');
    } catch (error, stackTrace) {
      Logger.error('Error caching token: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to cache token');
    }
  }

  @override
  Future<void> clearCachedToken() async {
    try {
      await _box.delete(_tokenKey);
      Logger.info('Cleared cached token from local storage');
    } catch (error, stackTrace) {
      Logger.error('Error clearing cached token: $error', stackTrace: stackTrace);
      throw CacheFailure(message: 'Failed to clear cached token');
    }
  }

  @override
  Future<bool> isUserCached() async {
    try {
      return _box.containsKey(_userKey);
    } catch (error, stackTrace) {
      Logger.error('Error checking if user is cached: $error', stackTrace: stackTrace);
      return false;
    }
  }
}
