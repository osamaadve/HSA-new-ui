// =====================================================
// HSA FLUTTER SESSION MANAGER
// =====================================================
// Comprehensive session management with tenant context
// persistence and restoration for Flutter mobile app
// =====================================================

import 'dart:convert';
import 'dart:developer' as developer;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../storage/storage_service.dart';
import '../config/app_config.dart';
import '../middleware/auth_middleware.dart';

/// Persistent session data structure
class PersistentSessionData {
  final String sessionId;
  final String authUserId;
  final TenantContext tenantContext;
  final Map<String, dynamic> sessionData;
  final DateTime expiresAt;
  final DateTime lastActivity;

  PersistentSessionData({
    required this.sessionId,
    required this.authUserId,
    required this.tenantContext,
    required this.sessionData,
    required this.expiresAt,
    required this.lastActivity,
  });

  factory PersistentSessionData.fromJson(Map<String, dynamic> json) {
    return PersistentSessionData(
      sessionId: json['sessionId'] ?? '',
      authUserId: json['authUserId'] ?? '',
      tenantContext: TenantContext.fromJson(json['tenantContext'] ?? {}),
      sessionData: Map<String, dynamic>.from(json['sessionData'] ?? {}),
      expiresAt: DateTime.parse(json['expiresAt'] ?? DateTime.now().toIso8601String()),
      lastActivity: DateTime.parse(json['lastActivity'] ?? DateTime.now().toIso8601String()),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'sessionId': sessionId,
      'authUserId': authUserId,
      'tenantContext': tenantContext.toJson(),
      'sessionData': sessionData,
      'expiresAt': expiresAt.toIso8601String(),
      'lastActivity': lastActivity.toIso8601String(),
    };
  }

  bool get isExpired => DateTime.now().isAfter(expiresAt);
  bool get isValid => !isExpired && authUserId.isNotEmpty && tenantContext.isValid;
}

/// Device information for session tracking
class DeviceInfo {
  final String deviceType;
  final String platform;
  final String appVersion;
  final String deviceId;
  final Map<String, dynamic> metadata;

  DeviceInfo({
    required this.deviceType,
    required this.platform,
    required this.appVersion,
    required this.deviceId,
    this.metadata = const {},
  });

  Map<String, dynamic> toJson() {
    return {
      'deviceType': deviceType,
      'platform': platform,
      'appVersion': appVersion,
      'deviceId': deviceId,
      'metadata': metadata,
    };
  }
}

/// Session restoration result
class SessionRestorationResult {
  final bool success;
  final PersistentSessionData? sessionData;
  final String? error;

  SessionRestorationResult({
    required this.success,
    this.sessionData,
    this.error,
  });
}

/// Flutter Session Manager
class SessionManager {
  static final SessionManager _instance = SessionManager._internal();
  factory SessionManager() => _instance;
  SessionManager._internal();

  final SupabaseClient _supabase = Supabase.instance.client;
  StorageService? _storage;
  
  static const String _sessionKey = 'hsa_persistent_session';
  static const String _sessionIdKey = 'hsa_session_id';
  static const Duration _sessionExtendThreshold = Duration(hours: 2);
  
  PersistentSessionData? _currentSession;
  bool _initialized = false;

  /// Initialize session manager with storage
  Future<void> initialize(StorageService storage) async {
    _storage = storage;
    _initialized = true;
    await _loadStoredSession();
  }

  /// Create a new persistent session
  Future<SessionRestorationResult> createSession(
    String authUserId,
    String tenantId,
    {DeviceInfo? deviceInfo}
  ) async {
    try {
      if (!_initialized || _storage == null) {
        throw Exception('SessionManager not initialized');
      }

      // Generate session ID
      final sessionId = _generateSessionId();
      
      // Build device info
      final fullDeviceInfo = deviceInfo ?? await _buildDeviceInfo();
      
      // Create session in database via Supabase function
      final response = await _supabase.rpc('create_persistent_session', params: {
        'session_id_param': sessionId,
        'auth_user_id_param': authUserId,
        'tenant_id_param': tenantId,
        'device_info_param': fullDeviceInfo.toJson(),
        'expires_in_hours': 168, // 7 days
      });

      final result = (response as List).first;
      if (result['success'] != true) {
        return SessionRestorationResult(
          success: false,
          error: result['message'] ?? 'Session creation failed',
        );
      }

      // Build session data from response
      final sessionData = PersistentSessionData(
        sessionId: sessionId,
        authUserId: authUserId,
        tenantContext: TenantContext.fromJson(result['tenant_context']),
        sessionData: Map<String, dynamic>.from(result['session_data'] ?? {}),
        expiresAt: DateTime.parse(result['expires_at']),
        lastActivity: DateTime.now(),
      );

      // Store session locally and in memory
      await _storeSession(sessionData);
      _currentSession = sessionData;

      developer.log('Session created successfully: $sessionId', name: 'SessionManager');
      
      return SessionRestorationResult(success: true, sessionData: sessionData);

    } catch (error) {
      developer.log('Session creation error: $error', name: 'SessionManager');
      return SessionRestorationResult(success: false, error: error.toString());
    }
  }

  /// Restore session from storage or server
  Future<SessionRestorationResult> restoreSession() async {
    try {
      if (!_initialized || _storage == null) {
        return SessionRestorationResult(success: false, error: 'SessionManager not initialized');
      }

      // Check if we have a valid session in memory
      if (_currentSession?.isValid == true) {
        await _refreshSessionActivity();
        return SessionRestorationResult(success: true, sessionData: _currentSession);
      }

      // Try to load from local storage
      final storedSession = await _loadStoredSession();
      if (storedSession?.isValid == true) {
        // Verify session with server
        final serverResult = await _restoreFromServer(storedSession!.sessionId);
        if (serverResult.success) {
          _currentSession = serverResult.sessionData;
          await _storeSession(_currentSession!);
          return serverResult;
        }
      }

      // No valid session found
      await _clearStoredSession();
      _currentSession = null;
      
      return SessionRestorationResult(success: false, error: 'No valid session found');

    } catch (error) {
      developer.log('Session restoration error: $error', name: 'SessionManager');
      await _clearStoredSession();
      _currentSession = null;
      
      return SessionRestorationResult(success: false, error: error.toString());
    }
  }

  /// Extend current session expiry
  Future<bool> extendSession({int extendByHours = 24}) async {
    try {
      if (_currentSession == null) return false;

      // Check if extension is needed
      final timeUntilExpiry = _currentSession!.expiresAt.difference(DateTime.now());
      if (timeUntilExpiry > _sessionExtendThreshold) {
        return true; // No extension needed
      }

      // Extend session on server
      final response = await _supabase.rpc('extend_session_expiry', params: {
        'session_id_param': _currentSession!.sessionId,
        'extend_by_hours': extendByHours,
      });

      final result = (response as List).first;
      if (result['success'] != true) {
        developer.log('Session extension failed: ${result['message']}', name: 'SessionManager');
        return false;
      }

      // Update local session data
      final updatedSession = PersistentSessionData(
        sessionId: _currentSession!.sessionId,
        authUserId: _currentSession!.authUserId,
        tenantContext: _currentSession!.tenantContext,
        sessionData: _currentSession!.sessionData,
        expiresAt: DateTime.parse(result['new_expires_at']),
        lastActivity: DateTime.now(),
      );

      _currentSession = updatedSession;
      await _storeSession(updatedSession);

      developer.log('Session extended until: ${updatedSession.expiresAt}', name: 'SessionManager');
      return true;

    } catch (error) {
      developer.log('Session extension error: $error', name: 'SessionManager');
      return false;
    }
  }

  /// Invalidate current session
  Future<void> invalidateSession({bool clearAll = false}) async {
    try {
      if (_currentSession != null) {
        // Invalidate on server
        await _supabase.rpc('invalidate_sessions', params: {
          'auth_user_id_param': _currentSession!.authUserId,
          'tenant_id_param': clearAll ? null : _currentSession!.tenantContext.id,
        });
      }
    } catch (error) {
      developer.log('Session invalidation error: $error', name: 'SessionManager');
    } finally {
      // Always clear local session
      await _clearStoredSession();
      _currentSession = null;
    }
  }

  /// Get current session data
  PersistentSessionData? get currentSession => _currentSession;

  /// Check if session is valid
  bool get hasValidSession => _currentSession?.isValid == true;

  /// Get tenant context from current session
  TenantContext? get tenantContext => _currentSession?.tenantContext;

  // =====================================================
  // PRIVATE HELPER METHODS
  // =====================================================

  Future<PersistentSessionData?> _loadStoredSession() async {
    try {
      final sessionJson = await _storage!.getString(_sessionKey);
      if (sessionJson == null) return null;

      final sessionMap = json.decode(sessionJson) as Map<String, dynamic>;
      return PersistentSessionData.fromJson(sessionMap);
    } catch (error) {
      developer.log('Error loading stored session: $error', name: 'SessionManager');
      await _clearStoredSession();
      return null;
    }
  }

  Future<void> _storeSession(PersistentSessionData session) async {
    try {
      final sessionJson = json.encode(session.toJson());
      await _storage!.setString(_sessionKey, sessionJson);
      await _storage!.setString(_sessionIdKey, session.sessionId);
    } catch (error) {
      developer.log('Error storing session: $error', name: 'SessionManager');
    }
  }

  Future<void> _clearStoredSession() async {
    try {
      await _storage!.remove(_sessionKey);
      await _storage!.remove(_sessionIdKey);
    } catch (error) {
      developer.log('Error clearing stored session: $error', name: 'SessionManager');
    }
  }

  Future<SessionRestorationResult> _restoreFromServer(String sessionId) async {
    try {
      final response = await _supabase.rpc('restore_persistent_session', params: {
        'session_id_param': sessionId,
        'refresh_activity': true,
      });

      final result = (response as List).first;
      if (result['success'] != true) {
        return SessionRestorationResult(
          success: false,
          error: result['message'] ?? 'Server restoration failed',
        );
      }

      // Build session data from server response
      final sessionData = PersistentSessionData(
        sessionId: sessionId,
        authUserId: result['auth_user_id'],
        tenantContext: TenantContext.fromJson(result['tenant_context']),
        sessionData: Map<String, dynamic>.from(result['session_data'] ?? {}),
        expiresAt: DateTime.parse(result['expires_at']),
        lastActivity: DateTime.now(),
      );

      return SessionRestorationResult(success: true, sessionData: sessionData);

    } catch (error) {
      developer.log('Server restoration error: $error', name: 'SessionManager');
      return SessionRestorationResult(success: false, error: error.toString());
    }
  }

  Future<void> _refreshSessionActivity() async {
    if (_currentSession == null) return;

    try {
      // Update last activity locally
      final updatedSession = PersistentSessionData(
        sessionId: _currentSession!.sessionId,
        authUserId: _currentSession!.authUserId,
        tenantContext: _currentSession!.tenantContext,
        sessionData: _currentSession!.sessionData,
        expiresAt: _currentSession!.expiresAt,
        lastActivity: DateTime.now(),
      );

      _currentSession = updatedSession;
      await _storeSession(updatedSession);

      // Periodically sync with server (every 5 minutes)
      final timeSinceLastActivity = DateTime.now().difference(_currentSession!.lastActivity);
      if (timeSinceLastActivity.inMinutes >= 5) {
        await _supabase.rpc('restore_persistent_session', params: {
          'session_id_param': _currentSession!.sessionId,
          'refresh_activity': true,
        });
      }
    } catch (error) {
      developer.log('Error refreshing session activity: $error', name: 'SessionManager');
    }
  }

  String _generateSessionId() {
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final random = (timestamp * 1000 + DateTime.now().microsecond).toString();
    return 'sess_mobile_${timestamp}_${random.substring(random.length - 6)}';
  }

  Future<DeviceInfo> _buildDeviceInfo() async {
    // In a real app, you'd use device_info_plus package
    return DeviceInfo(
      deviceType: 'mobile',
      platform: 'flutter',
      appVersion: '1.0.0',
      deviceId: 'flutter_device_${DateTime.now().millisecondsSinceEpoch}',
      metadata: {
        'created_at': DateTime.now().toIso8601String(),
        'sdk_version': 'flutter_3.x',
      },
    );
  }
}

/// Extension for TenantContext serialization
extension TenantContextSerialization on TenantContext {
  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'schemaName': schemaName,
      'mode': mode,
      'subscriptionTier': subscriptionTier,
      'status': status,
      'verified': verified,
      'settings': settings,
      'features': features,
      'limits': limits,
    };
  }

  static TenantContext fromJson(Map<String, dynamic> json) {
    return TenantContext(
      id: json['id'] ?? json['tenant_id'] ?? '',
      name: json['name'] ?? json['tenant_name'] ?? '',
      schemaName: json['schemaName'] ?? json['schema_name'] ?? '',
      mode: json['mode'] ?? 'single',
      subscriptionTier: json['subscriptionTier'] ?? json['subscription_tier'] ?? 'basic',
      status: json['status'] ?? 'active',
      verified: json['verified'] ?? true,
      settings: Map<String, dynamic>.from(json['settings'] ?? {}),
      features: Map<String, dynamic>.from(json['features'] ?? {}),
      limits: Map<String, dynamic>.from(json['limits'] ?? {}),
    );
  }

  bool get isValid => id.isNotEmpty && schemaName.isNotEmpty && status == 'active';
}
