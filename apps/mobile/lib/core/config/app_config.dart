import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Application configuration class that manages environment variables
/// and application-wide settings
class AppConfig {
  AppConfig._();

  // Environment variables
  static String get supabaseUrl => dotenv.env['SUPABASE_URL'] ?? '';
  static String get supabaseAnonKey => dotenv.env['SUPABASE_ANON_KEY'] ?? '';
  static String get supabaseServiceRoleKey => dotenv.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '';
  
  // API Configuration
  static String get apiBaseUrl => dotenv.env['API_BASE_URL'] ?? '';
  static String get websocketUrl => dotenv.env['WEBSOCKET_URL'] ?? '';
  
  // Firebase Configuration
  static String get firebaseProjectId => dotenv.env['FIREBASE_PROJECT_ID'] ?? '';
  static String get firebaseApiKey => dotenv.env['FIREBASE_API_KEY'] ?? '';
  
  // App Configuration
  static String get appName => 'HSA Support';
  static String get appVersion => '1.0.0';
  static String get supportEmail => dotenv.env['SUPPORT_EMAIL'] ?? 'support@example.com';
  static String get privacyPolicyUrl => dotenv.env['PRIVACY_POLICY_URL'] ?? '';
  static String get termsOfServiceUrl => dotenv.env['TERMS_OF_SERVICE_URL'] ?? '';
  
  // Feature Flags
  static bool get enableBiometricAuth => dotenv.env['ENABLE_BIOMETRIC_AUTH']?.toLowerCase() == 'true';
  static bool get enablePushNotifications => dotenv.env['ENABLE_PUSH_NOTIFICATIONS']?.toLowerCase() == 'true';
  static bool get enableOfflineMode => dotenv.env['ENABLE_OFFLINE_MODE']?.toLowerCase() == 'true';
  static bool get enableAnalytics => dotenv.env['ENABLE_ANALYTICS']?.toLowerCase() == 'true';
  
  // Debug Configuration
  static bool get isDebugMode => dotenv.env['DEBUG_MODE']?.toLowerCase() == 'true';
  static bool get enableDebugLogs => dotenv.env['ENABLE_DEBUG_LOGS']?.toLowerCase() == 'true';
  static bool get enableNetworkLogs => dotenv.env['ENABLE_NETWORK_LOGS']?.toLowerCase() == 'true';
  
  // Cache and Storage
  static int get cacheMaxSize => int.tryParse(dotenv.env['CACHE_MAX_SIZE'] ?? '') ?? 100; // MB
  static int get offlineDataRetentionDays => int.tryParse(dotenv.env['OFFLINE_DATA_RETENTION_DAYS'] ?? '') ?? 7;
  
  // Network Configuration
  static int get connectionTimeoutSeconds => int.tryParse(dotenv.env['CONNECTION_TIMEOUT_SECONDS'] ?? '') ?? 30;
  static int get receiveTimeoutSeconds => int.tryParse(dotenv.env['RECEIVE_TIMEOUT_SECONDS'] ?? '') ?? 30;
  static int get maxRetryAttempts => int.tryParse(dotenv.env['MAX_RETRY_ATTEMPTS'] ?? '') ?? 3;
  
  // Real-time Configuration
  static int get realtimeHeartbeatIntervalMs => int.tryParse(dotenv.env['REALTIME_HEARTBEAT_INTERVAL_MS'] ?? '') ?? 30000;
  static int get realtimeReconnectDelayMs => int.tryParse(dotenv.env['REALTIME_RECONNECT_DELAY_MS'] ?? '') ?? 5000;
  
  // UI Configuration
  static int get ticketsPerPage => int.tryParse(dotenv.env['TICKETS_PER_PAGE'] ?? '') ?? 20;
  static int get messagesPerPage => int.tryParse(dotenv.env['MESSAGES_PER_PAGE'] ?? '') ?? 50;
  static int get maxFileUploadSizeMB => int.tryParse(dotenv.env['MAX_FILE_UPLOAD_SIZE_MB'] ?? '') ?? 10;
  
  // Security Configuration
  static int get sessionTimeoutMinutes => int.tryParse(dotenv.env['SESSION_TIMEOUT_MINUTES'] ?? '') ?? 30;
  static int get maxLoginAttempts => int.tryParse(dotenv.env['MAX_LOGIN_ATTEMPTS'] ?? '') ?? 5;
  static int get lockoutDurationMinutes => int.tryParse(dotenv.env['LOCKOUT_DURATION_MINUTES'] ?? '') ?? 15;
  
  // Notification Configuration
  static bool get showNotificationBadge => dotenv.env['SHOW_NOTIFICATION_BADGE']?.toLowerCase() != 'false';
  static bool get vibrationEnabled => dotenv.env['VIBRATION_ENABLED']?.toLowerCase() != 'false';
  static bool get soundEnabled => dotenv.env['SOUND_ENABLED']?.toLowerCase() != 'false';
  
  // Multi-tenant Configuration
  static String get defaultTenantDomain => dotenv.env['DEFAULT_TENANT_DOMAIN'] ?? '';
  static bool get allowTenantSwitching => dotenv.env['ALLOW_TENANT_SWITCHING']?.toLowerCase() == 'true';
  
  // Development helpers
  static bool get skipOnboarding => isDebugMode && dotenv.env['SKIP_ONBOARDING']?.toLowerCase() == 'true';
  static bool get mockApiResponses => isDebugMode && dotenv.env['MOCK_API_RESPONSES']?.toLowerCase() == 'true';
  
  /// Validates that all required configuration values are present
  static bool validateConfig() {
    final requiredVars = [
      supabaseUrl,
      supabaseAnonKey,
    ];
    
    return requiredVars.every((value) => value.isNotEmpty);
  }
  
  /// Returns a map of all configuration values for debugging
  static Map<String, dynamic> getConfigMap() {
    return {
      'appName': appName,
      'appVersion': appVersion,
      'isDebugMode': isDebugMode,
      'supabaseUrl': supabaseUrl.isNotEmpty ? '***configured***' : 'missing',
      'supabaseAnonKey': supabaseAnonKey.isNotEmpty ? '***configured***' : 'missing',
      'apiBaseUrl': apiBaseUrl.isNotEmpty ? apiBaseUrl : 'not configured',
      'enableBiometricAuth': enableBiometricAuth,
      'enablePushNotifications': enablePushNotifications,
      'enableOfflineMode': enableOfflineMode,
      'cacheMaxSize': cacheMaxSize,
      'connectionTimeoutSeconds': connectionTimeoutSeconds,
      'ticketsPerPage': ticketsPerPage,
      'maxFileUploadSizeMB': maxFileUploadSizeMB,
    };
  }
}
