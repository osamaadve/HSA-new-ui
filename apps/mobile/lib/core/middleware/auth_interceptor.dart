// =====================================================
// HSA FLUTTER AUTH INTERCEPTOR
// =====================================================
// HTTP interceptor for Flutter app that automatically
// adds tenant context and JWT claims to API requests
// =====================================================

import 'dart:developer' as developer;
import 'package:dio/dio.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'auth_middleware.dart';

/// HTTP Interceptor for automatic tenant context and authentication
class AuthInterceptor extends Interceptor {
  final AuthMiddleware _authMiddleware = AuthMiddleware();
  final SupabaseClient _supabase = Supabase.instance.client;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    try {
      // Get current enhanced session
      final session = await _authMiddleware.getCurrentSession();
      
      if (session?.isAuthenticated == true) {
        // Add Authorization header
        options.headers['Authorization'] = 'Bearer ${session!.session!.accessToken}';
        
        // Add tenant context headers if available
        if (session.hasTenantContext) {
          final tenant = session.tenant!;
          final claims = session.claims!;
          
          options.headers.addAll({
            'X-Tenant-ID': tenant.id,
            'X-Tenant-Schema': tenant.schemaName,
            'X-Tenant-Role': claims.tenantRole ?? '',
            'X-Tenant-Verified': tenant.verified.toString(),
            'X-User-Role-Weight': (claims.roleWeight ?? 1).toString(),
            'X-Subscription-Tier': tenant.subscriptionTier,
          });

          // Add API version and client info
          options.headers.addAll({
            'X-Client-Type': 'flutter',
            'X-Client-Version': '1.0.0', // Should come from app config
            'X-API-Version': 'v1',
          });
        }
      }

      // Add request logging
      developer.log(
        'API Request: ${options.method} ${options.uri}',
        name: 'AuthInterceptor',
      );

      handler.next(options);
    } catch (error) {
      developer.log(
        'Error in request interceptor: $error',
        name: 'AuthInterceptor',
      );
      handler.next(options);
    }
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    // Log successful responses
    developer.log(
      'API Response: ${response.statusCode} ${response.requestOptions.uri}',
      name: 'AuthInterceptor',
    );
    
    handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    try {
      // Handle authentication errors
      if (err.response?.statusCode == 401) {
        developer.log('Authentication error detected', name: 'AuthInterceptor');
        
        // Try to refresh token
        final refreshedSession = await _authMiddleware.refreshSession();
        
        if (refreshedSession?.isAuthenticated == true) {
          // Retry the request with new token
          final options = err.requestOptions;
          options.headers['Authorization'] = 'Bearer ${refreshedSession!.session!.accessToken}';
          
          try {
            final dio = Dio();
            dio.interceptors.add(AuthInterceptor());
            
            final response = await dio.fetch(options);
            handler.resolve(response);
            return;
          } catch (retryError) {
            developer.log('Retry failed: $retryError', name: 'AuthInterceptor');
          }
        }
        
        // If refresh fails, sign out user
        await _authMiddleware.signOut();
      }

      // Handle tenant access errors
      if (err.response?.statusCode == 403) {
        final errorData = err.response?.data;
        if (errorData is Map && errorData['code'] == 'TENANT_ACCESS_DENIED') {
          developer.log('Tenant access denied', name: 'AuthInterceptor');
          await _authMiddleware.signOut();
        }
      }

      // Log error
      developer.log(
        'API Error: ${err.response?.statusCode} ${err.requestOptions.uri} - ${err.message}',
        name: 'AuthInterceptor',
      );

      handler.next(err);
    } catch (error) {
      developer.log(
        'Error in error interceptor: $error',
        name: 'AuthInterceptor',
      );
      handler.next(err);
    }
  }
}

/// Dio client factory with auth interceptor
class ApiClient {
  static Dio? _instance;
  
  static Dio get instance {
    _instance ??= _createDio();
    return _instance!;
  }

  static Dio _createDio() {
    final dio = Dio();
    
    // Add auth interceptor
    dio.interceptors.add(AuthInterceptor());
    
    // Add logging interceptor for debug builds
    dio.interceptors.add(LogInterceptor(
      requestBody: true,
      responseBody: true,
      requestHeader: true,
      responseHeader: false,
      error: true,
      logPrint: (obj) => developer.log(obj.toString(), name: 'API'),
    ));

    // Configure default options
    dio.options = BaseOptions(
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
      sendTimeout: const Duration(seconds: 30),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    );

    return dio;
  }

  /// Reset the instance (useful for testing or configuration changes)
  static void reset() {
    _instance = null;
  }
}
