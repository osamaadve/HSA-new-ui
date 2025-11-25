import 'package:get_it/get_it.dart';
import 'package:dio/dio.dart';
import 'package:hive/hive.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

import '../config/app_config.dart';
import '../network/dio_client.dart';
import '../storage/storage_service.dart';
import '../utils/logger.dart';

import '../../features/auth/data/datasources/auth_local_datasource.dart';
import '../../features/auth/data/datasources/auth_remote_datasource.dart';
import '../../features/auth/data/repositories/auth_repository_impl.dart';
import '../../features/auth/domain/repositories/auth_repository.dart';
import '../../features/auth/domain/usecases/login_usecase.dart';
import '../../features/auth/domain/usecases/logout_usecase.dart';
import '../../features/auth/domain/usecases/get_current_user_usecase.dart';
import '../../features/auth/presentation/bloc/auth_bloc.dart';

import '../../features/tenant/data/datasources/tenant_local_datasource.dart';
import '../../features/tenant/data/datasources/tenant_remote_datasource.dart';
import '../../features/tenant/data/repositories/tenant_repository_impl.dart';
import '../../features/tenant/domain/repositories/tenant_repository.dart';
import '../../features/tenant/domain/usecases/setup_tenant_usecase.dart';
import '../../features/tenant/domain/usecases/get_tenant_usecase.dart';
import '../../features/tenant/presentation/bloc/tenant_bloc.dart';

import '../../features/tickets/data/datasources/tickets_local_datasource.dart';
import '../../features/tickets/data/datasources/tickets_remote_datasource.dart';
import '../../features/tickets/data/repositories/tickets_repository_impl.dart';
import '../../features/tickets/domain/repositories/tickets_repository.dart';
import '../../features/tickets/domain/usecases/get_tickets_usecase.dart';
import '../../features/tickets/domain/usecases/get_ticket_detail_usecase.dart';
import '../../features/tickets/domain/usecases/create_ticket_usecase.dart';
import '../../features/tickets/domain/usecases/update_ticket_usecase.dart';
import '../../features/tickets/presentation/bloc/tickets_bloc.dart';
import '../../features/tickets/presentation/bloc/ticket_detail_bloc.dart';

import '../../features/connectivity/data/datasources/connectivity_datasource.dart';
import '../../features/connectivity/data/repositories/connectivity_repository_impl.dart';
import '../../features/connectivity/domain/repositories/connectivity_repository.dart';
import '../../features/connectivity/presentation/bloc/connectivity_bloc.dart';

import '../../features/chat/data/datasources/chat_local_datasource.dart';
import '../../features/chat/data/datasources/chat_remote_datasource.dart';
import '../../features/chat/data/repositories/chat_repository_impl.dart';
import '../../features/chat/domain/repositories/chat_repository.dart';
import '../../features/chat/domain/usecases/get_messages_usecase.dart';
import '../../features/chat/domain/usecases/send_message_usecase.dart';
import '../../features/chat/domain/usecases/retry_message_usecase.dart';
import '../../features/chat/presentation/bloc/chat_bloc.dart';

/// Service locator using GetIt for dependency injection
class ServiceLocator {
  static final GetIt _getIt = GetIt.instance;

  static T get<T extends Object>() => _getIt.get<T>();

  static Future<void> init() async {
    Logger.info('Initializing service locator...');

    // Core services
    await _initCoreServices();
    
    // Data sources
    await _initDataSources();
    
    // Repositories
    await _initRepositories();
    
    // Use cases
    await _initUseCases();
    
    // BLoCs
    await _initBlocs();

    Logger.info('Service locator initialization complete');
  }

  /// Initialize core services
  static Future<void> _initCoreServices() async {
    // Shared Preferences
    final sharedPreferences = await SharedPreferences.getInstance();
    _getIt.registerLazySingleton<SharedPreferences>(() => sharedPreferences);

    // Hive boxes
    final authBox = await Hive.openBox('auth');
    final tenantBox = await Hive.openBox('tenant');
    final ticketsBox = await Hive.openBox('tickets');
    final chatBox = await Hive.openBox('chat');
    final settingsBox = await Hive.openBox('settings');

    _getIt.registerLazySingleton<Box>(() => authBox, instanceName: 'authBox');
    _getIt.registerLazySingleton<Box>(() => tenantBox, instanceName: 'tenantBox');
    _getIt.registerLazySingleton<Box>(() => ticketsBox, instanceName: 'ticketsBox');
    _getIt.registerLazySingleton<Box>(() => chatBox, instanceName: 'chatBox');
    _getIt.registerLazySingleton<Box>(() => settingsBox, instanceName: 'settingsBox');

    // Storage Service
    _getIt.registerLazySingleton<StorageService>(
      () => StorageService(sharedPreferences),
    );

    // Connectivity
    _getIt.registerLazySingleton<Connectivity>(() => Connectivity());

    // Dio client
    _getIt.registerLazySingleton<DioClient>(() => DioClient());
    _getIt.registerLazySingleton<Dio>(() => _getIt<DioClient>().dio);
  }

  /// Initialize data sources
  static Future<void> _initDataSources() async {
    // Auth data sources
    _getIt.registerLazySingleton<AuthLocalDataSource>(
      () => AuthLocalDataSourceImpl(_getIt<Box>(instanceName: 'authBox')),
    );
    _getIt.registerLazySingleton<AuthRemoteDataSource>(
      () => AuthRemoteDataSourceImpl(_getIt<Dio>()),
    );

    // Tenant data sources
    _getIt.registerLazySingleton<TenantLocalDataSource>(
      () => TenantLocalDataSourceImpl(_getIt<Box>(instanceName: 'tenantBox')),
    );
    _getIt.registerLazySingleton<TenantRemoteDataSource>(
      () => TenantRemoteDataSourceImpl(_getIt<Dio>()),
    );

    // Tickets data sources
    _getIt.registerLazySingleton<TicketsLocalDataSource>(
      () => TicketsLocalDataSourceImpl(_getIt<Box>(instanceName: 'ticketsBox')),
    );
    _getIt.registerLazySingleton<TicketsRemoteDataSource>(
      () => TicketsRemoteDataSourceImpl(_getIt<Dio>()),
    );

    // Connectivity data source
    _getIt.registerLazySingleton<ConnectivityDataSource>(
      () => ConnectivityDataSourceImpl(_getIt<Connectivity>()),
    );

    // Chat data sources
    _getIt.registerLazySingleton<ChatLocalDataSource>(
      () => ChatLocalDataSourceImpl(_getIt<Box>(instanceName: 'chatBox')),
    );
    _getIt.registerLazySingleton<ChatRemoteDataSource>(
      () => ChatRemoteDataSourceImpl(_getIt<Dio>()),
    );
  }

  /// Initialize repositories
  static Future<void> _initRepositories() async {
    // Auth repository
    _getIt.registerLazySingleton<AuthRepository>(
      () => AuthRepositoryImpl(
        localDataSource: _getIt<AuthLocalDataSource>(),
        remoteDataSource: _getIt<AuthRemoteDataSource>(),
        storageService: _getIt<StorageService>(),
      ),
    );

    // Tenant repository
    _getIt.registerLazySingleton<TenantRepository>(
      () => TenantRepositoryImpl(
        localDataSource: _getIt<TenantLocalDataSource>(),
        remoteDataSource: _getIt<TenantRemoteDataSource>(),
      ),
    );

    // Tickets repository
    _getIt.registerLazySingleton<TicketsRepository>(
      () => TicketsRepositoryImpl(
        localDataSource: _getIt<TicketsLocalDataSource>(),
        remoteDataSource: _getIt<TicketsRemoteDataSource>(),
      ),
    );

    // Connectivity repository
    _getIt.registerLazySingleton<ConnectivityRepository>(
      () => ConnectivityRepositoryImpl(
        dataSource: _getIt<ConnectivityDataSource>(),
      ),
    );

    // Chat repository
    _getIt.registerLazySingleton<ChatRepository>(
      () => ChatRepositoryImpl(
        localDataSource: _getIt<ChatLocalDataSource>(),
        remoteDataSource: _getIt<ChatRemoteDataSource>(),
      ),
    );
  }

  /// Initialize use cases
  static Future<void> _initUseCases() async {
    // Auth use cases
    _getIt.registerLazySingleton<LoginUseCase>(
      () => LoginUseCase(_getIt<AuthRepository>()),
    );
    _getIt.registerLazySingleton<LogoutUseCase>(
      () => LogoutUseCase(_getIt<AuthRepository>()),
    );
    _getIt.registerLazySingleton<GetCurrentUserUseCase>(
      () => GetCurrentUserUseCase(_getIt<AuthRepository>()),
    );

    // Tenant use cases
    _getIt.registerLazySingleton<SetupTenantUseCase>(
      () => SetupTenantUseCase(_getIt<TenantRepository>()),
    );
    _getIt.registerLazySingleton<GetTenantUseCase>(
      () => GetTenantUseCase(_getIt<TenantRepository>()),
    );

    // Tickets use cases
    _getIt.registerLazySingleton<GetTicketsUseCase>(
      () => GetTicketsUseCase(_getIt<TicketsRepository>()),
    );
    _getIt.registerLazySingleton<GetTicketDetailUseCase>(
      () => GetTicketDetailUseCase(_getIt<TicketsRepository>()),
    );
    _getIt.registerLazySingleton<CreateTicketUseCase>(
      () => CreateTicketUseCase(_getIt<TicketsRepository>()),
    );
    _getIt.registerLazySingleton<UpdateTicketUseCase>(
      () => UpdateTicketUseCase(_getIt<TicketsRepository>()),
    );

    // Chat use cases
    _getIt.registerLazySingleton<GetMessagesUseCase>(
      () => GetMessagesUseCase(_getIt<ChatRepository>()),
    );
    _getIt.registerLazySingleton<SendMessageUseCase>(
      () => SendMessageUseCase(_getIt<ChatRepository>()),
    );
    _getIt.registerLazySingleton<RetryMessageUseCase>(
      () => RetryMessageUseCase(_getIt<ChatRepository>()),
    );
  }

  /// Initialize BLoCs
  static Future<void> _initBlocs() async {
    // Auth BLoC
    _getIt.registerFactory<AuthBloc>(
      () => AuthBloc(
        loginUseCase: _getIt<LoginUseCase>(),
        logoutUseCase: _getIt<LogoutUseCase>(),
        getCurrentUserUseCase: _getIt<GetCurrentUserUseCase>(),
      ),
    );

    // Tenant BLoC
    _getIt.registerFactory<TenantBloc>(
      () => TenantBloc(
        setupTenantUseCase: _getIt<SetupTenantUseCase>(),
        getTenantUseCase: _getIt<GetTenantUseCase>(),
      ),
    );

    // Tickets BLoC
    _getIt.registerFactory<TicketsBloc>(
      () => TicketsBloc(
        getTicketsUseCase: _getIt<GetTicketsUseCase>(),
        createTicketUseCase: _getIt<CreateTicketUseCase>(),
      ),
    );

    // Ticket Detail BLoC
    _getIt.registerFactory<TicketDetailBloc>(
      () => TicketDetailBloc(
        getTicketDetailUseCase: _getIt<GetTicketDetailUseCase>(),
        updateTicketUseCase: _getIt<UpdateTicketUseCase>(),
      ),
    );

    // Connectivity BLoC
    _getIt.registerFactory<ConnectivityBloc>(
      () => ConnectivityBloc(
        repository: _getIt<ConnectivityRepository>(),
      ),
    );
  }

  /// Reset all dependencies (useful for testing)
  static Future<void> reset() async {
    await _getIt.reset();
  }

  /// Check if a dependency is registered
  static bool isRegistered<T extends Object>({String? instanceName}) {
    return _getIt.isRegistered<T>(instanceName: instanceName);
  }

  /// Get all registered dependencies info (for debugging)
  static Map<String, String> getRegisteredDependencies() {
    final Map<String, String> dependencies = {};
    
    // This is a simplified version - GetIt doesn't provide a direct way to list all registrations
    // In a real implementation, you might want to maintain a registry or use reflection
    dependencies['Auth'] = 'AuthBloc, AuthRepository, LoginUseCase, LogoutUseCase';
    dependencies['Tenant'] = 'TenantBloc, TenantRepository, SetupTenantUseCase';
    dependencies['Tickets'] = 'TicketsBloc, TicketDetailBloc, TicketsRepository';
    dependencies['Core'] = 'DioClient, StorageService, Connectivity';
    
    return dependencies;
  }
}
