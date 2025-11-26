// =====================================================
// HSA FLUTTER AUTH MIDDLEWARE
// =====================================================
// Authentication middleware for Flutter mobile app
// Handles JWT claims validation and tenant context
// =====================================================

import 'dart:convert';
import 'dart:developer' as developer;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';
import '../storage/storage_service.dart';
import '../../features/auth/domain/entities/user.dart' as auth_entities;

/// JWT Claims structure matching server implementation
class JWTClaims {
  final String? tenantId;
  final String? schemaName;
  final String? tenantRole;
  final String? tenantName;
  final String? tenantSubdomain;
  final String? tenantMode;
  final String? subscriptionTier;
  final String? tenantStatus;
  final bool? tenantVerified;
  final int? roleWeight;
  final int? issuedAt;

  JWTClaims({
    this.tenantId,
    this.schemaName,
    this.tenantRole,
    this.tenantName,
    this.tenantSubdomain,
    this.tenantMode,
    this.subscriptionTier,
    this.tenantStatus,
    this.tenantVerified,
    this.roleWeight,
    this.issuedAt,
  });

  factory JWTClaims.fromMap(Map<String, dynamic> map) {
    return JWTClaims(
      tenantId: map['tenant_id'],
      schemaName: map['schema_name'],
      tenantRole: map['tenant_role'],
      tenantName: map['tenant_name'],
      tenantSubdomain: map['tenant_subdomain'],
      tenantMode: map['tenant_mode'],
      subscriptionTier: map['subscription_tier'],
      tenantStatus: map['tenant_status'],
      tenantVerified: map['tenant_verified'],
      roleWeight: map['role_weight'],
      issuedAt: map['issued_at'],
    );
  }

  bool get isValid => 
      tenantId != null && 
      schemaName != null && 
      tenantRole != null &&
      tenantVerified == true &&
      tenantStatus == 'active';
}

/// Tenant context for Flutter mobile application
class TenantContext {
  final String id;
  final String name;
  final String schemaName;
  final String mode;
  final String subscriptionTier;
  final String status;
  final bool verified;
  final Map<String, dynamic> settings;
  final Map<String, dynamic> features;
  final Map<String, dynamic> limits;

  TenantContext({
    required this.id,
    required this.name,
    required this.schemaName,
    required this.mode,
    required this.subscriptionTier,
    required this.status,
    required this.verified,
    required this.settings,
    required this.features,
    required this.limits,
  });

  factory TenantContext.fromClaims(JWTClaims claims, Map<String, dynamic>? tenantData) {
    return TenantContext(
      id: claims.tenantId ?? '',
      name: claims.tenantName ?? '',
      schemaName: claims.schemaName ?? '',
      mode: claims.tenantMode ?? 'single',
      subscriptionTier: claims.subscriptionTier ?? 'basic',
      status: claims.tenantStatus ?? 'unknown',
      verified: claims.tenantVerified ?? false,
      settings: tenantData?['settings'] ?? {},
      features: tenantData?['features'] ?? {},
      limits: tenantData?['limits'] ?? {},
    );
  }

  List<String> get availableFeatures {
    const tierFeatures = {
      'basic': ['tickets', 'users', 'basic_analytics'],
      'professional': ['tickets', 'users', 'analytics', 'teams', 'sla_management', 'automation'],
      'enterprise': ['tickets', 'users', 'advanced_analytics', 'teams', 'sla_management', 'automation', 'api_access', 'custom_integrations']
    };
    
    return tierFeatures[subscriptionTier] ?? tierFeatures['basic']!;
  }

  bool hasFeature(String feature) => availableFeatures.contains(feature);
}

/// Enhanced session data with tenant context
class EnhancedSession {
  final Session? session;
  final auth_entities.User? user;
  final TenantContext? tenant;
  final JWTClaims? claims;

  EnhancedSession({
    this.session,
    this.user,
    this.tenant,
    this.claims,
  });

  bool get isAuthenticated => session != null && user != null;
  bool get hasTenantContext => tenant != null && claims?.isValid == true;
  bool get isValid => isAuthenticated && hasTenantContext;
}

/// Flutter Authentication Middleware
class AuthMiddleware {
  static final AuthMiddleware _instance = AuthMiddleware._internal();
  factory AuthMiddleware() => _instance;
  AuthMiddleware._internal();

  final SupabaseClient _supabase = Supabase.instance.client;
  final StorageService _storage = StorageService();

  EnhancedSession? _currentSession;
  DateTime? _lastValidation;
  static const Duration _validationInterval = Duration(minutes: 5);

  /// Get current enhanced session with tenant context
  Future<EnhancedSession?> getCurrentSession({bool forceRefresh = false}) async {
    try {
      // Return cached session if recent and not forcing refresh
      if (!forceRefresh && 
          _currentSession != null && 
          _lastValidation != null &&
          DateTime.now().difference(_lastValidation!) < _validationInterval) {
        return _currentSession;
      }

      // Get Supabase session
      final session = _supabase.auth.currentSession;
      if (session == null) {
        _currentSession = null;
        return null;
      }

      // Extract JWT claims
      final claims = _parseJWTClaims(session.accessToken);
      if (claims == null) {
        developer.log('Failed to parse JWT claims', name: 'AuthMiddleware');
        _currentSession = null;
        return null;
      }

      // Validate claims if tenant context exists
      if (claims.tenantId != null) {
        final isValid = await _validateTenantClaims(session.user.id, claims);
        if (!isValid) {
          developer.log('JWT claims validation failed', name: 'AuthMiddleware');
          await signOut();
          return null;
        }

        // Set tenant context in Supabase
        await _setTenantContext(claims.schemaName!);
      }

      // Get user data
      final user = await _getCurrentUser();
      
      // Get tenant context
      final tenant = claims.tenantId != null 
          ? await _getTenantContext(claims)
          : null;

      _currentSession = EnhancedSession(
        session: session,
        user: user,
        tenant: tenant,
        claims: claims,
      );

      _lastValidation = DateTime.now();
      return _currentSession;

    } catch (error) {
      developer.log('Error getting current session: $error', name: 'AuthMiddleware');
      _currentSession = null;
      return null;
    }
  }

  /// Validate user has required roles
  Future<bool> hasRequiredRole(List<String> requiredRoles) async {
    final session = await getCurrentSession();
    if (session?.claims?.tenantRole == null) return false;
    
    return requiredRoles.contains(session!.claims!.tenantRole);
  }

  /// Check if user can manage another user (role hierarchy)
  Future<bool> canManageUser(int targetRoleWeight) async {
    final session = await getCurrentSession();
    if (session?.claims?.roleWeight == null) return false;
    
    return session!.claims!.roleWeight! > targetRoleWeight;
  }

  /// Validate tenant context is active and accessible
  Future<bool> validateTenantContext() async {
    final session = await getCurrentSession();
    return session?.hasTenantContext == true;
  }

  /// Check if tenant has specific feature
  Future<bool> hasTenantFeature(String feature) async {
    final session = await getCurrentSession();
    return session?.tenant?.hasFeature(feature) == true;
  }

  /// Sign out and clear context
  Future<void> signOut() async {
    try {
      await _supabase.auth.signOut();
      _currentSession = null;
      _lastValidation = null;
      await _storage.clearAll();
      developer.log('User signed out successfully', name: 'AuthMiddleware');
    } catch (error) {
      developer.log('Error signing out: $error', name: 'AuthMiddleware');
    }
  }

  /// Refresh session and update claims
  Future<EnhancedSession?> refreshSession() async {
    try {
      await _supabase.auth.refreshSession();
      return await getCurrentSession(forceRefresh: true);
    } catch (error) {
      developer.log('Error refreshing session: $error', name: 'AuthMiddleware');
      return null;
    }
  }

  /// Listen to authentication state changes
  Stream<EnhancedSession?> get authStateChanges {
    return _supabase.auth.onAuthStateChange.asyncMap((authState) async {
      if (authState.event == AuthChangeEvent.signedOut) {
        _currentSession = null;
        _lastValidation = null;
        return null;
      }
      
      if (authState.event == AuthChangeEvent.signedIn ||
          authState.event == AuthChangeEvent.tokenRefreshed) {
        return await getCurrentSession(forceRefresh: true);
      }
      
      return _currentSession;
    });
  }

  // =====================================================
  // PRIVATE HELPER METHODS
  // =====================================================

  /// Parse JWT claims from access token
  JWTClaims? _parseJWTClaims(String accessToken) {
    try {
      final parts = accessToken.split('.');
      if (parts.length != 3) return null;

      final payload = parts[1];
      final normalized = base64Url.normalize(payload);
      final decoded = utf8.decode(base64Url.decode(normalized));
      final claims = json.decode(decoded) as Map<String, dynamic>;

      return JWTClaims.fromMap(claims);
    } catch (error) {
      developer.log('Error parsing JWT claims: $error', name: 'AuthMiddleware');
      return null;
    }
  }

  /// Validate JWT claims against database
  Future<bool> _validateTenantClaims(String userId, JWTClaims claims) async {
    try {
      if (claims.tenantId == null || claims.schemaName == null) {
        return false;
      }

      final response = await _supabase.rpc('validate_jwt_claims', params: {
        'auth_user_id_param': userId,
        'tenant_id_param': claims.tenantId,
        'schema_name_param': claims.schemaName,
      });

      return response == true;
    } catch (error) {
      developer.log('Error validating JWT claims: $error', name: 'AuthMiddleware');
      return false;
    }
  }

  /// Set tenant context in Supabase
  Future<void> _setTenantContext(String schemaName) async {
    try {
      await _supabase.rpc('set_tenant_context', params: {
        'tenant_schema_name': schemaName,
      });
    } catch (error) {
      developer.log('Error setting tenant context: $error', name: 'AuthMiddleware');
      // Don't throw - context will be set by individual API calls
    }
  }

  /// Get current user data from tenant schema
  Future<auth_entities.User?> _getCurrentUser() async {
    try {
      final userId = _supabase.auth.currentUser?.id;
      if (userId == null) return null;

      final response = await _supabase
          .from('users')
          .select()
          .eq('id', userId)
          .single();

      return auth_entities.User.fromMap(response);
    } catch (error) {
      developer.log('Error getting current user: $error', name: 'AuthMiddleware');
      return null;
    }
  }

  /// Get tenant context from claims
  Future<TenantContext?> _getTenantContext(JWTClaims claims) async {
    try {
      if (claims.tenantId == null) return null;

      // Get additional tenant data from database
      final response = await _supabase
          .from('tenants')
          .select('settings, features, limits')
          .eq('id', claims.tenantId)
          .single();

      return TenantContext.fromClaims(claims, response);
    } catch (error) {
      developer.log('Error getting tenant context: $error', name: 'AuthMiddleware');
      // Return basic context from claims
      return TenantContext.fromClaims(claims, null);
    }
  }
}

/// Helper extension for role weights
extension RoleHierarchy on String {
  int get roleWeight {
    const hierarchy = {
      'system_admin': 4,
      'support_manager': 3,
      'support_agent': 2,
      'customer': 1,
    };
    return hierarchy[this] ?? 1;
  }

  bool isHigherThan(String otherRole) {
    return roleWeight > otherRole.roleWeight;
  }
}
