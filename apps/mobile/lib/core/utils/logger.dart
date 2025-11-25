import 'dart:developer' as developer;
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';

/// Centralized logging utility with different log levels and output options
class Logger {
  Logger._();

  static const String _appTag = 'HSA_Mobile';

  /// Log levels
  static const int _levelVerbose = 0;
  static const int _levelDebug = 1;
  static const int _levelInfo = 2;
  static const int _levelWarning = 3;
  static const int _levelError = 4;

  /// Current minimum log level (configurable)
  static int _minLogLevel = kDebugMode ? _levelDebug : _levelInfo;

  /// Enable or disable logging based on configuration
  static bool get _isLoggingEnabled => AppConfig.enableDebugLogs || kDebugMode;

  /// Verbose logging (most detailed)
  static void verbose(String message, {String? tag, Object? error, StackTrace? stackTrace}) {
    _log(_levelVerbose, message, tag: tag, error: error, stackTrace: stackTrace);
  }

  /// Debug logging
  static void debug(String message, {String? tag, Object? error, StackTrace? stackTrace}) {
    _log(_levelDebug, message, tag: tag, error: error, stackTrace: stackTrace);
  }

  /// Info logging
  static void info(String message, {String? tag, Object? error, StackTrace? stackTrace}) {
    _log(_levelInfo, message, tag: tag, error: error, stackTrace: stackTrace);
  }

  /// Warning logging
  static void warning(String message, {String? tag, Object? error, StackTrace? stackTrace}) {
    _log(_levelWarning, message, tag: tag, error: error, stackTrace: stackTrace);
  }

  /// Error logging
  static void error(String message, {String? tag, Object? error, StackTrace? stackTrace}) {
    _log(_levelError, message, tag: tag, error: error, stackTrace: stackTrace);
  }

  /// Internal logging method
  static void _log(
    int level,
    String message, {
    String? tag,
    Object? error,
    StackTrace? stackTrace,
  }) {
    if (!_isLoggingEnabled || level < _minLogLevel) return;

    final timestamp = DateTime.now().toIso8601String();
    final logTag = tag ?? _appTag;
    final levelName = _getLevelName(level);
    
    String logMessage = '[$timestamp] [$levelName] [$logTag] $message';
    
    if (error != null) {
      logMessage += '\nError: $error';
    }
    
    if (stackTrace != null) {
      logMessage += '\nStack trace:\n$stackTrace';
    }

    // Use dart:developer log for better integration with debugging tools
    developer.log(
      logMessage,
      name: logTag,
      level: _getDeveloperLogLevel(level),
      error: error,
      stackTrace: stackTrace,
    );

    // Also print to console in debug mode
    if (kDebugMode) {
      print(logMessage);
    }
  }

  /// Get level name for display
  static String _getLevelName(int level) {
    switch (level) {
      case _levelVerbose:
        return 'VERBOSE';
      case _levelDebug:
        return 'DEBUG';
      case _levelInfo:
        return 'INFO';
      case _levelWarning:
        return 'WARNING';
      case _levelError:
        return 'ERROR';
      default:
        return 'UNKNOWN';
    }
  }

  /// Convert to dart:developer log level
  static int _getDeveloperLogLevel(int level) {
    switch (level) {
      case _levelVerbose:
        return 500;
      case _levelDebug:
        return 700;
      case _levelInfo:
        return 800;
      case _levelWarning:
        return 900;
      case _levelError:
        return 1000;
      default:
        return 800;
    }
  }

  /// Set minimum log level
  static void setLogLevel(int level) {
    _minLogLevel = level;
    info('Log level set to ${_getLevelName(level)}');
  }

  /// Log HTTP requests
  static void httpRequest(String method, String url, {Map<String, dynamic>? headers, dynamic body}) {
    if (!AppConfig.enableNetworkLogs) return;
    
    debug('HTTP Request: $method $url', tag: 'HTTP');
    if (headers != null && headers.isNotEmpty) {
      debug('Headers: $headers', tag: 'HTTP');
    }
    if (body != null) {
      debug('Body: $body', tag: 'HTTP');
    }
  }

  /// Log HTTP responses
  static void httpResponse(int statusCode, String url, {dynamic body, Duration? duration}) {
    if (!AppConfig.enableNetworkLogs) return;
    
    String durationText = duration != null ? ' (${duration.inMilliseconds}ms)' : '';
    debug('HTTP Response: $statusCode $url$durationText', tag: 'HTTP');
    if (body != null && statusCode >= 400) {
      debug('Response Body: $body', tag: 'HTTP');
    }
  }

  /// Log navigation events
  static void navigation(String route, {Map<String, dynamic>? parameters}) {
    debug('Navigation: $route${parameters != null ? ' with $parameters' : ''}', tag: 'NAVIGATION');
  }

  /// Log authentication events
  static void auth(String event, {String? userId, bool success = true}) {
    String message = 'Auth: $event';
    if (userId != null) {
      message += ' for user $userId';
    }
    message += success ? ' (success)' : ' (failed)';
    info(message, tag: 'AUTH');
  }

  /// Log database operations
  static void database(String operation, String table, {String? id, bool success = true}) {
    String message = 'DB: $operation on $table';
    if (id != null) {
      message += ' (id: $id)';
    }
    message += success ? ' (success)' : ' (failed)';
    debug(message, tag: 'DATABASE');
  }

  /// Log bloc events
  static void bloc(String blocName, String event, {String? state}) {
    String message = 'BLoC: $blocName -> $event';
    if (state != null) {
      message += ' -> $state';
    }
    debug(message, tag: 'BLOC');
  }

  /// Log cache operations
  static void cache(String operation, String key, {bool hit = false}) {
    String message = 'Cache: $operation $key';
    if (operation == 'get') {
      message += hit ? ' (hit)' : ' (miss)';
    }
    debug(message, tag: 'CACHE');
  }

  /// Log performance metrics
  static void performance(String operation, Duration duration, {Map<String, dynamic>? metrics}) {
    String message = 'Performance: $operation took ${duration.inMilliseconds}ms';
    if (metrics != null) {
      message += ' $metrics';
    }
    info(message, tag: 'PERFORMANCE');
  }

  /// Log feature usage
  static void feature(String featureName, String action, {Map<String, dynamic>? properties}) {
    String message = 'Feature: $featureName.$action';
    if (properties != null) {
      message += ' $properties';
    }
    info(message, tag: 'FEATURE');
  }

  /// Log crashes and critical errors
  static void crash(String error, StackTrace stackTrace, {Map<String, dynamic>? context}) {
    String message = 'CRASH: $error';
    if (context != null) {
      message += '\nContext: $context';
    }
    Logger.error(message, stackTrace: stackTrace, tag: 'CRASH');
  }

  /// Log analytics events
  static void analytics(String eventName, {Map<String, dynamic>? parameters}) {
    if (AppConfig.enableAnalytics) {
      String message = 'Analytics: $eventName';
      if (parameters != null) {
        message += ' $parameters';
      }
      info(message, tag: 'ANALYTICS');
    }
  }

  /// Log tenant-specific events
  static void tenant(String tenantId, String event, {String? details}) {
    String message = 'Tenant: $tenantId - $event';
    if (details != null) {
      message += ' ($details)';
    }
    info(message, tag: 'TENANT');
  }

  /// Log real-time events
  static void realtime(String channel, String event, {dynamic payload}) {
    String message = 'Realtime: $channel/$event';
    if (payload != null) {
      message += ' - $payload';
    }
    debug(message, tag: 'REALTIME');
  }

  /// Get log statistics (for debugging)
  static Map<String, int> getLogStats() {
    // In a real implementation, you might want to track log counts
    return {
      'verbose': 0,
      'debug': 0,
      'info': 0,
      'warning': 0,
      'error': 0,
    };
  }

  /// Clear log history (if implemented)
  static void clearLogs() {
    info('Log history cleared', tag: 'LOGGER');
  }
}
