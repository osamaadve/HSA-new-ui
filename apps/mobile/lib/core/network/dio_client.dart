import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../utils/logger.dart';
import '../storage/storage_service.dart';

/// HTTP client configuration using Dio
class DioClient {
  late final Dio _dio;

  Dio get dio => _dio;

  DioClient() {
    _dio = Dio();
    _configureDio();
    _setupInterceptors();
  }

  /// Configure Dio with base settings
  void _configureDio() {
    _dio.options = BaseOptions(
      baseUrl: AppConfig.apiBaseUrl.isNotEmpty 
          ? AppConfig.apiBaseUrl 
          : AppConfig.supabaseUrl,
      connectTimeout: Duration(seconds: AppConfig.connectionTimeoutSeconds),
      receiveTimeout: Duration(seconds: AppConfig.receiveTimeoutSeconds),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'apikey': AppConfig.supabaseAnonKey,
      },
    );
  }

  /// Setup interceptors for logging, auth, and error handling
  void _setupInterceptors() {
    // Request interceptor
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          await _handleRequest(options);
          handler.next(options);
        },
        onResponse: (response, handler) {
          _handleResponse(response);
          handler.next(response);
        },
        onError: (error, handler) {
          _handleError(error);
          handler.next(error);
        },
      ),
    );

    // Logging interceptor (only in debug mode)
    if (AppConfig.enableNetworkLogs && kDebugMode) {
      _dio.interceptors.add(
        LogInterceptor(
          request: true,
          requestHeader: true,
          requestBody: true,
          responseHeader: false,
          responseBody: true,
          error: true,
          logPrint: (object) => Logger.debug('HTTP: $object'),
        ),
      );
    }

    // Retry interceptor
    _dio.interceptors.add(
      InterceptorsWrapper(
        onError: (error, handler) async {
          if (_shouldRetry(error)) {
            final retryCount = error.requestOptions.extra['retryCount'] as int? ?? 0;
            if (retryCount < AppConfig.maxRetryAttempts) {
              error.requestOptions.extra['retryCount'] = retryCount + 1;
              
              // Exponential backoff
              final delay = Duration(milliseconds: 1000 * (retryCount + 1));
              await Future.delayed(delay);
              
              try {
                final response = await _dio.fetch(error.requestOptions);
                handler.resolve(response);
                return;
              } catch (e) {
                // If retry also fails, continue with original error
              }
            }
          }
          handler.next(error);
        },
      ),
    );
  }

  /// Handle request preprocessing
  Future<void> _handleRequest(RequestOptions options) async {
    // Add authentication token if available
    try {
      // This would be injected from ServiceLocator if needed
      // For now, we'll use a simple approach
      final token = await _getAuthToken();
      if (token != null) {
        options.headers['Authorization'] = 'Bearer $token';
      }

      // Add tenant context headers if available
      final tenantHeaders = await _getTenantHeaders();
      options.headers.addAll(tenantHeaders);

      // Add request ID for tracing
      options.headers['X-Request-ID'] = _generateRequestId();

      Logger.debug('Request: ${options.method} ${options.path}');
    } catch (e) {
      Logger.error('Error in request interceptor: $e');
    }
  }

  /// Handle response processing
  void _handleResponse(Response response) {
    Logger.debug('Response: ${response.statusCode} ${response.requestOptions.path}');
  }

  /// Handle error processing
  void _handleError(DioException error) {
    Logger.error('HTTP Error: ${error.type} - ${error.message}');
    
    // Log additional error details
    if (error.response != null) {
      Logger.error('Error Response: ${error.response?.statusCode} - ${error.response?.data}');
    }
  }

  /// Determine if request should be retried
  bool _shouldRetry(DioException error) {
    // Retry on network errors and 5xx server errors
    return error.type == DioExceptionType.connectionTimeout ||
           error.type == DioExceptionType.receiveTimeout ||
           error.type == DioExceptionType.connectionError ||
           (error.response?.statusCode != null && 
            error.response!.statusCode! >= 500 &&
            error.response!.statusCode! < 600);
  }

  /// Get authentication token from storage
  Future<String?> _getAuthToken() async {
    try {
      // This should be properly injected, but for now we'll return null
      // In a real implementation, this would get the token from StorageService
      return null;
    } catch (e) {
      Logger.error('Error getting auth token: $e');
      return null;
    }
  }

  /// Get tenant-specific headers
  Future<Map<String, String>> _getTenantHeaders() async {
    final headers = <String, String>{};
    
    try {
      // Add tenant context headers
      // This should be properly injected from TenantService
      headers['X-Tenant-Schema'] = 'default'; // This would be dynamic
      
      return headers;
    } catch (e) {
      Logger.error('Error getting tenant headers: $e');
      return headers;
    }
  }

  /// Generate unique request ID
  String _generateRequestId() {
    return DateTime.now().millisecondsSinceEpoch.toString();
  }

  /// Convenience methods for common HTTP operations

  /// GET request
  Future<Response<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    return await _dio.get<T>(
      path,
      queryParameters: queryParameters,
      options: options,
      cancelToken: cancelToken,
    );
  }

  /// POST request
  Future<Response<T>> post<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    return await _dio.post<T>(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
      cancelToken: cancelToken,
    );
  }

  /// PUT request
  Future<Response<T>> put<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    return await _dio.put<T>(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
      cancelToken: cancelToken,
    );
  }

  /// PATCH request
  Future<Response<T>> patch<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    return await _dio.patch<T>(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
      cancelToken: cancelToken,
    );
  }

  /// DELETE request
  Future<Response<T>> delete<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    return await _dio.delete<T>(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
      cancelToken: cancelToken,
    );
  }

  /// Upload file
  Future<Response<T>> uploadFile<T>(
    String path,
    String filePath, {
    String? fileName,
    Map<String, dynamic>? data,
    ProgressCallback? onSendProgress,
    CancelToken? cancelToken,
  }) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(filePath, filename: fileName),
      if (data != null) ...data,
    });

    return await _dio.post<T>(
      path,
      data: formData,
      onSendProgress: onSendProgress,
      cancelToken: cancelToken,
      options: Options(
        headers: {'Content-Type': 'multipart/form-data'},
      ),
    );
  }

  /// Download file
  Future<Response> downloadFile(
    String path,
    String savePath, {
    Map<String, dynamic>? queryParameters,
    ProgressCallback? onReceiveProgress,
    CancelToken? cancelToken,
  }) async {
    return await _dio.download(
      path,
      savePath,
      queryParameters: queryParameters,
      onReceiveProgress: onReceiveProgress,
      cancelToken: cancelToken,
    );
  }
}
