import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';

import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'core/router/app_router.dart';
import 'core/di/service_locator.dart';
import 'core/utils/logger.dart';
import 'features/auth/presentation/bloc/auth_bloc.dart';
import 'features/tenant/domain/entities/tenant.dart';
import 'features/tenant/presentation/bloc/tenant_bloc.dart';
import 'features/connectivity/presentation/bloc/connectivity_bloc.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  
  // Initialize error handling
  FlutterError.onError = (errorDetails) {
    Logger.error('Flutter Error: ${errorDetails.exceptionAsString()}');
    FirebaseCrashlytics.instance.recordFlutterFatalError(errorDetails);
  };

  // Load environment variables
  await dotenv.load(fileName: ".env");
  
  // Initialize Firebase
  await Firebase.initializeApp();
  
  // Initialize Hive for local storage
  await Hive.initFlutter();
  
  // Initialize Supabase
  await Supabase.initialize(
    url: AppConfig.supabaseUrl,
    anonKey: AppConfig.supabaseAnonKey,
    debug: AppConfig.isDebugMode,
  );

  // Initialize dependency injection
  await ServiceLocator.init();

  // Set system UI overlay style
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: Colors.white,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  runApp(const HSAMobileApp());
}

class HSAMobileApp extends StatelessWidget {
  const HSAMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider<AuthBloc>(
          create: (context) => ServiceLocator.get<AuthBloc>()..add(AuthInitialized()),
        ),
        BlocProvider<TenantBloc>(
          create: (context) => ServiceLocator.get<TenantBloc>(),
        ),
        BlocProvider<ConnectivityBloc>(
          create: (context) => ServiceLocator.get<ConnectivityBloc>()..add(ConnectivityStarted()),
        ),
      ],
      child: BlocBuilder<TenantBloc, TenantState>(
        builder: (context, tenantState) {
          return MaterialApp.router(
            title: 'HSA Support',
            debugShowCheckedModeBanner: false,
            theme: AppTheme.lightTheme(
              primaryColor: tenantState is TenantLoaded 
                ? _getPrimaryColorFromTenant(tenantState.tenant) 
                : AppTheme.defaultPrimaryColor,
            ),
            darkTheme: AppTheme.darkTheme(
              primaryColor: tenantState is TenantLoaded 
                ? _getPrimaryColorFromTenant(tenantState.tenant) 
                : AppTheme.defaultPrimaryColor,
            ),
            themeMode: ThemeMode.system,
            routerConfig: AppRouter.router,
            builder: (context, child) {
              return BlocListener<ConnectivityBloc, ConnectivityState>(
                listener: (context, state) {
                  if (state is ConnectivityDisconnected) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Row(
                          children: [
                            const Icon(Icons.wifi_off, color: Colors.white),
                            const SizedBox(width: 8),
                            const Text('No internet connection'),
                          ],
                        ),
                        backgroundColor: Colors.orange,
                        duration: const Duration(seconds: 5),
                      ),
                    );
                  } else if (state is ConnectivityConnected) {
                    ScaffoldMessenger.of(context).hideCurrentSnackBar();
                  }
                },
                child: child ?? const SizedBox.shrink(),
              );
            },
          );
        },
      ),
    );
  }

  /// Helper method to extract primary color from tenant branding
  Color _getPrimaryColorFromTenant(Tenant tenant) {
    // Try to get primary color from tenant branding
    if (tenant.branding != null && tenant.branding!['primary_color'] != null) {
      final colorValue = tenant.branding!['primary_color'];
      if (colorValue is int) {
        return Color(colorValue);
      } else if (colorValue is String) {
        // Handle hex color string
        try {
          return Color(int.parse(colorValue.replaceFirst('#', '0xFF')));
        } catch (e) {
          // Fall back to default if parsing fails
          return AppTheme.defaultPrimaryColor;
        }
      }
    }
    // Return default color if no branding or primary color found
    return AppTheme.defaultPrimaryColor;
  }
}
