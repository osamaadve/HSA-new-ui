import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../config/app_config.dart';
import '../utils/logger.dart';

/// Storage service for managing local data persistence
class StorageService {
  final SharedPreferences _prefs;
  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
    aOptions: AndroidOptions(
      encryptedSharedPreferences: true,
    ),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );

  StorageService(this._prefs);

  // Storage keys
  static const String _keyAuthToken = 'auth_token';
  static const String _keyRefreshToken = 'refresh_token';
  static const String _keyUserId = 'user_id';
  static const String _keyUserData = 'user_data';
  static const String _keyTenantData = 'tenant_data';
  static const String _keyAppSettings = 'app_settings';
  static const String _keyOnboardingCompleted = 'onboarding_completed';
  static const String _keyBiometricEnabled = 'biometric_enabled';
  static const String _keyThemeMode = 'theme_mode';
  static const String _keyLanguageCode = 'language_code';
  static const String _keyNotificationSettings = 'notification_settings';

  /// Authentication methods

  Future<void> saveAuthToken(String token) async {
    await _secureStorage.write(key: _keyAuthToken, value: token);
    Logger.debug('Auth token saved');
  }

  Future<String?> getAuthToken() async {
    return await _secureStorage.read(key: _keyAuthToken);
  }

  Future<void> saveRefreshToken(String token) async {
    await _secureStorage.write(key: _keyRefreshToken, value: token);
    Logger.debug('Refresh token saved');
  }

  Future<String?> getRefreshToken() async {
    return await _secureStorage.read(key: _keyRefreshToken);
  }

  Future<void> clearAuthTokens() async {
    await _secureStorage.delete(key: _keyAuthToken);
    await _secureStorage.delete(key: _keyRefreshToken);
    Logger.debug('Auth tokens cleared');
  }

  /// User data methods

  Future<void> saveUserId(String userId) async {
    await _prefs.setString(_keyUserId, userId);
  }

  Future<String?> getUserId() async {
    return _prefs.getString(_keyUserId);
  }

  Future<void> saveUserData(Map<String, dynamic> userData) async {
    final jsonString = jsonEncode(userData);
    await _prefs.setString(_keyUserData, jsonString);
    Logger.debug('User data saved');
  }

  Future<Map<String, dynamic>?> getUserData() async {
    final jsonString = _prefs.getString(_keyUserData);
    if (jsonString != null) {
      try {
        return jsonDecode(jsonString) as Map<String, dynamic>;
      } catch (e) {
        Logger.error('Error decoding user data: $e');
        return null;
      }
    }
    return null;
  }

  Future<void> clearUserData() async {
    await _prefs.remove(_keyUserId);
    await _prefs.remove(_keyUserData);
    Logger.debug('User data cleared');
  }

  /// Tenant data methods

  Future<void> saveTenantData(Map<String, dynamic> tenantData) async {
    final jsonString = jsonEncode(tenantData);
    await _prefs.setString(_keyTenantData, jsonString);
    Logger.debug('Tenant data saved');
  }

  Future<Map<String, dynamic>?> getTenantData() async {
    final jsonString = _prefs.getString(_keyTenantData);
    if (jsonString != null) {
      try {
        return jsonDecode(jsonString) as Map<String, dynamic>;
      } catch (e) {
        Logger.error('Error decoding tenant data: $e');
        return null;
      }
    }
    return null;
  }

  Future<void> clearTenantData() async {
    await _prefs.remove(_keyTenantData);
    Logger.debug('Tenant data cleared');
  }

  /// App settings methods

  Future<void> saveAppSettings(Map<String, dynamic> settings) async {
    final jsonString = jsonEncode(settings);
    await _prefs.setString(_keyAppSettings, jsonString);
  }

  Future<Map<String, dynamic>?> getAppSettings() async {
    final jsonString = _prefs.getString(_keyAppSettings);
    if (jsonString != null) {
      try {
        return jsonDecode(jsonString) as Map<String, dynamic>;
      } catch (e) {
        Logger.error('Error decoding app settings: $e');
        return null;
      }
    }
    return null;
  }

  /// Onboarding methods

  Future<void> setOnboardingCompleted(bool completed) async {
    await _prefs.setBool(_keyOnboardingCompleted, completed);
  }

  Future<bool> isOnboardingCompleted() async {
    return _prefs.getBool(_keyOnboardingCompleted) ?? false;
  }

  /// Biometric authentication methods

  Future<void> setBiometricEnabled(bool enabled) async {
    await _prefs.setBool(_keyBiometricEnabled, enabled);
  }

  Future<bool> isBiometricEnabled() async {
    return _prefs.getBool(_keyBiometricEnabled) ?? false;
  }

  /// Theme methods

  Future<void> setThemeMode(String themeMode) async {
    await _prefs.setString(_keyThemeMode, themeMode);
  }

  Future<String?> getThemeMode() async {
    return _prefs.getString(_keyThemeMode);
  }

  /// Language methods

  Future<void> setLanguageCode(String languageCode) async {
    await _prefs.setString(_keyLanguageCode, languageCode);
  }

  Future<String?> getLanguageCode() async {
    return _prefs.getString(_keyLanguageCode);
  }

  /// Notification settings methods

  Future<void> saveNotificationSettings(Map<String, dynamic> settings) async {
    final jsonString = jsonEncode(settings);
    await _prefs.setString(_keyNotificationSettings, jsonString);
  }

  Future<Map<String, dynamic>?> getNotificationSettings() async {
    final jsonString = _prefs.getString(_keyNotificationSettings);
    if (jsonString != null) {
      try {
        return jsonDecode(jsonString) as Map<String, dynamic>;
      } catch (e) {
        Logger.error('Error decoding notification settings: $e');
        return null;
      }
    }
    return null;
  }

  /// Generic methods for custom data

  Future<void> setString(String key, String value) async {
    await _prefs.setString(key, value);
  }

  Future<String?> getString(String key) async {
    return _prefs.getString(key);
  }

  Future<void> setInt(String key, int value) async {
    await _prefs.setInt(key, value);
  }

  Future<int?> getInt(String key) async {
    return _prefs.getInt(key);
  }

  Future<void> setBool(String key, bool value) async {
    await _prefs.setBool(key, value);
  }

  Future<bool?> getBool(String key) async {
    return _prefs.getBool(key);
  }

  Future<void> setDouble(String key, double value) async {
    await _prefs.setDouble(key, value);
  }

  Future<double?> getDouble(String key) async {
    return _prefs.getDouble(key);
  }

  Future<void> setStringList(String key, List<String> value) async {
    await _prefs.setStringList(key, value);
  }

  Future<List<String>?> getStringList(String key) async {
    return _prefs.getStringList(key);
  }

  /// Secure storage methods for sensitive data

  Future<void> setSecureString(String key, String value) async {
    await _secureStorage.write(key: key, value: value);
  }

  Future<String?> getSecureString(String key) async {
    return await _secureStorage.read(key: key);
  }

  Future<void> deleteSecureString(String key) async {
    await _secureStorage.delete(key: key);
  }

  Future<void> clearSecureStorage() async {
    await _secureStorage.deleteAll();
  }

  /// Cache management methods

  Future<void> setCacheData(String key, Map<String, dynamic> data, {Duration? expiry}) async {
    final cacheItem = {
      'data': data,
      'timestamp': DateTime.now().millisecondsSinceEpoch,
      'expiry': expiry?.inMilliseconds,
    };
    await setString('cache_$key', jsonEncode(cacheItem));
  }

  Future<Map<String, dynamic>?> getCacheData(String key) async {
    final jsonString = await getString('cache_$key');
    if (jsonString != null) {
      try {
        final cacheItem = jsonDecode(jsonString) as Map<String, dynamic>;
        final timestamp = cacheItem['timestamp'] as int;
        final expiry = cacheItem['expiry'] as int?;
        
        if (expiry != null) {
          final expiryTime = timestamp + expiry;
          if (DateTime.now().millisecondsSinceEpoch > expiryTime) {
            // Cache expired
            await remove('cache_$key');
            return null;
          }
        }
        
        return cacheItem['data'] as Map<String, dynamic>;
      } catch (e) {
        Logger.error('Error decoding cache data: $e');
        await remove('cache_$key');
        return null;
      }
    }
    return null;
  }

  /// Utility methods

  Future<bool> containsKey(String key) async {
    return _prefs.containsKey(key);
  }

  Future<void> remove(String key) async {
    await _prefs.remove(key);
  }

  Future<void> clearAll() async {
    await _prefs.clear();
    await _secureStorage.deleteAll();
    Logger.info('All storage data cleared');
  }

  Future<void> clearExpiredCache() async {
    final keys = _prefs.getKeys();
    for (final key in keys) {
      if (key.startsWith('cache_')) {
        final jsonString = _prefs.getString(key);
        if (jsonString != null) {
          try {
            final cacheItem = jsonDecode(jsonString) as Map<String, dynamic>;
            final timestamp = cacheItem['timestamp'] as int;
            final expiry = cacheItem['expiry'] as int?;
            
            if (expiry != null) {
              final expiryTime = timestamp + expiry;
              if (DateTime.now().millisecondsSinceEpoch > expiryTime) {
                await _prefs.remove(key);
              }
            }
          } catch (e) {
            // Remove corrupted cache data
            await _prefs.remove(key);
          }
        }
      }
    }
    Logger.debug('Expired cache cleared');
  }

  /// Get storage statistics
  Future<Map<String, dynamic>> getStorageStats() async {
    final keys = _prefs.getKeys();
    int totalKeys = keys.length;
    int cacheKeys = keys.where((key) => key.startsWith('cache_')).length;
    
    return {
      'totalKeys': totalKeys,
      'cacheKeys': cacheKeys,
      'regularKeys': totalKeys - cacheKeys,
      'hasAuthToken': await getAuthToken() != null,
      'hasUserData': await getUserData() != null,
      'hasTenantData': await getTenantData() != null,
    };
  }
}
