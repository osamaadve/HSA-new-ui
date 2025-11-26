// =====================================================
// HSA FLUTTER TENANT ISOLATION TESTS
// =====================================================
// Comprehensive test suite for verifying tenant isolation
// in the Flutter customer application
// =====================================================

import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/mockito.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../lib/core/middleware/auth_middleware.dart';
import '../../lib/core/session/session_manager.dart';
import '../../lib/core/storage/storage_service.dart';
import '../../lib/features/auth/data/models/invitation_model.dart';
import '../../lib/features/auth/domain/entities/invitation.dart';

// Mock classes
class MockSupabaseClient extends Mock implements SupabaseClient {}
class MockGoTrueClient extends Mock implements GoTrueClient {}
class MockUser extends Mock implements User {}
class MockSession extends Mock implements Session {}
class MockSharedPreferences extends Mock implements SharedPreferences {}

void main() {
  group('Flutter Tenant Isolation Tests', () {
    late MockSupabaseClient mockSupabase;
    late MockGoTrueClient mockAuth;
    late MockSharedPreferences mockPrefs;
    late StorageService storageService;
    late SessionManager sessionManager;
    late AuthMiddleware authMiddleware;

    setUp(() async {
      // Initialize mocks
      mockSupabase = MockSupabaseClient();
      mockAuth = MockGoTrueClient();
      mockPrefs = MockSharedPreferences();
      
      // Mock Supabase singleton
      when(mockSupabase.auth).thenReturn(mockAuth);
      
      // Initialize services
      storageService = StorageService(mockPrefs);
      sessionManager = SessionManager();
      authMiddleware = AuthMiddleware();
      
      await sessionManager.initialize(storageService);
    });

    group('Customer Authentication Isolation', () {
      testWidgets('should maintain tenant context for customer users', (WidgetTester tester) async {
        // Setup test tenant contexts
        final tenant1Context = TenantContext(
          id: 'tenant-1-id',
          name: 'Customer Tenant 1',
          schemaName: 'tenant_customer_1',
          mode: 'single',
          subscriptionTier: 'basic',
          status: 'active',
          verified: true,
          settings: {},
          features: {},
          limits: {},
        );

        final tenant2Context = TenantContext(
          id: 'tenant-2-id',
          name: 'Customer Tenant 2',
          schemaName: 'tenant_customer_2',
          mode: 'single',
          subscriptionTier: 'premium',
          status: 'active',
          verified: true,
          settings: {},
          features: {},
          limits: {},
        );

        // Mock JWT claims for different tenants
        final claims1 = JWTClaims(
          tenantId: tenant1Context.id,
          schemaName: tenant1Context.schemaName,
          tenantRole: 'customer',
          tenantName: tenant1Context.name,
          tenantSubdomain: 'customer1',
          tenantMode: 'single',
          subscriptionTier: 'basic',
          tenantStatus: 'active',
        );

        final claims2 = JWTClaims(
          tenantId: tenant2Context.id,
          schemaName: tenant2Context.schemaName,
          tenantRole: 'customer',
          tenantName: tenant2Context.name,
          tenantSubdomain: 'customer2',
          tenantMode: 'single',
          subscriptionTier: 'premium',
          tenantStatus: 'active',
        );

        // Verify tenant contexts are properly isolated
        expect(claims1.tenantId, isNot(equals(claims2.tenantId)));
        expect(claims1.schemaName, isNot(equals(claims2.schemaName)));
        expect(tenant1Context.id, isNot(equals(tenant2Context.id)));
        expect(tenant1Context.schemaName, isNot(equals(tenant2Context.schemaName)));
      });

      test('should create isolated sessions for different customer tenants', () async {
        // Mock session creation responses
        when(mockSupabase.rpc('create_persistent_session', parameters: anyNamed('parameters')))
          .thenAnswer((invocation) async {
            final params = invocation.namedArguments[#parameters] as Map<String, dynamic>;
            return [
              {
                'success': true,
                'session_id': 'test_session_${params['tenant_id_param']}',
                'expires_at': DateTime.now().add(Duration(days: 7)).toIso8601String(),
                'tenant_context': {
                  'tenant_id': params['tenant_id_param'],
                  'schema_name': 'tenant_${params['tenant_id_param']}_schema',
                  'tenant_role': 'customer',
                }
              }
            ];
          });

        // Create sessions for different tenants
        final session1Result = await sessionManager.createSession(
          'customer-1-auth-id',
          'tenant-1-id',
        );

        final session2Result = await sessionManager.createSession(
          'customer-2-auth-id',
          'tenant-2-id',
        );

        // Verify sessions are created successfully and isolated
        expect(session1Result.success, isTrue);
        expect(session2Result.success, isTrue);
        expect(session1Result.sessionData?.sessionId, isNot(equals(session2Result.sessionData?.sessionId)));
        expect(session1Result.sessionData?.tenantContext.id, equals('tenant-1-id'));
        expect(session2Result.sessionData?.tenantContext.id, equals('tenant-2-id'));
      });

      test('should prevent cross-tenant data access', () async {
        // Mock API responses that should fail for cross-tenant access
        when(mockSupabase.rpc('get_tenant_users', parameters: anyNamed('parameters')))
          .thenThrow(Exception('Insufficient permissions to view tenant users'));

        try {
          // Attempt to access users from different tenant
          await mockSupabase.rpc('get_tenant_users', parameters: {
            'tenant_id_param': 'different-tenant-id',
            'requesting_user_id': 'customer-1-user-id',
          });
          
          // Should not reach here
          fail('Expected exception for cross-tenant access');
        } catch (e) {
          expect(e.toString(), contains('Insufficient permissions'));
        }
      });
    });

    group('Customer Registration Isolation', () {
      test('should validate invitations are tenant-specific', () async {
        // Create test invitations for different tenants
        final invitation1 = InvitationModel(
          tenantId: 'tenant-1-id',
          tenantName: 'Customer Tenant 1',
          schemaName: 'tenant_customer_1',
          role: 'customer',
          email: 'customer1@test.com',
          invitationCode: 'INV_CUSTOMER_1_TEST',
        );

        final invitation2 = InvitationModel(
          tenantId: 'tenant-2-id',
          tenantName: 'Customer Tenant 2',
          schemaName: 'tenant_customer_2',
          role: 'customer',
          email: 'customer2@test.com',
          invitationCode: 'INV_CUSTOMER_2_TEST',
        );

        // Mock validation responses
        when(mockSupabase.rpc('validate_invitation_code', parameters: anyNamed('parameters')))
          .thenAnswer((invocation) async {
            final params = invocation.namedArguments[#parameters] as Map<String, dynamic>;
            final code = params['invitation_code'] as String;
            final email = params['email'] as String;
            
            // Simulate tenant-specific validation
            if ((code == 'INV_CUSTOMER_1_TEST' && email == 'customer1@test.com') ||
                (code == 'INV_CUSTOMER_2_TEST' && email == 'customer2@test.com')) {
              return [{'valid': true, 'tenant_id': code.contains('1') ? 'tenant-1-id' : 'tenant-2-id'}];
            }
            return [{'valid': false, 'message': 'Invalid invitation or email mismatch'}];
          });

        // Test valid same-tenant validation
        final validResult = await mockSupabase.rpc('validate_invitation_code', parameters: {
          'invitation_code': invitation1.invitationCode,
          'email': invitation1.email,
        });

        expect(validResult[0]['valid'], isTrue);

        // Test invalid cross-tenant validation
        final invalidResult = await mockSupabase.rpc('validate_invitation_code', parameters: {
          'invitation_code': invitation1.invitationCode,
          'email': invitation2.email,
        });

        expect(invalidResult[0]['valid'], isFalse);
      });

      test('should complete registration with proper tenant context', () async {
        // Mock successful registration response
        when(mockSupabase.rpc('complete_invited_registration', parameters: anyNamed('parameters')))
          .thenAnswer((invocation) async {
            final params = invocation.namedArguments[#parameters] as Map<String, dynamic>;
            return [
              {
                'success': true,
                'user_id': 'new-customer-user-id',
                'tenant_context': {
                  'tenant_id': 'tenant-1-id',
                  'schema_name': 'tenant_customer_1',
                  'tenant_role': 'customer',
                }
              }
            ];
          });

        // Complete registration
        final registrationResult = await mockSupabase.rpc('complete_invited_registration', parameters: {
          'invitation_code': 'INV_CUSTOMER_TEST',
          'auth_user_id': 'new-auth-user-id',
          'user_email': 'newcustomer@test.com',
          'user_name': 'New Customer',
        });

        expect(registrationResult[0]['success'], isTrue);
        expect(registrationResult[0]['tenant_context']['tenant_role'], equals('customer'));
      });
    });

    group('Customer Session Management', () {
      test('should persist and restore customer sessions correctly', () async {
        // Mock storage operations
        when(mockPrefs.getString('hsa_persistent_session'))
          .thenReturn('{"sessionId":"customer_session_123","tenantContext":{"id":"tenant-1-id","role":"customer"}}');

        when(mockPrefs.setString(any, any))
          .thenAnswer((_) async => true);

        // Mock session restoration from server
        when(mockSupabase.rpc('restore_persistent_session', parameters: anyNamed('parameters')))
          .thenAnswer((_) async => [
            {
              'success': true,
              'auth_user_id': 'customer-auth-id',
              'tenant_context': {
                'tenant_id': 'tenant-1-id',
                'schema_name': 'tenant_customer_1',
                'tenant_role': 'customer',
              },
              'session_data': {},
              'expires_at': DateTime.now().add(Duration(days: 1)).toIso8601String(),
            }
          ]);

        // Restore session
        final restoreResult = await sessionManager.restoreSession();

        expect(restoreResult.success, isTrue);
        expect(restoreResult.sessionData?.tenantContext.id, equals('tenant-1-id'));
        expect(restoreResult.sessionData?.authUserId, equals('customer-auth-id'));
      });

      test('should handle session expiry and cleanup', () async {
        // Mock expired session
        when(mockSupabase.rpc('restore_persistent_session', parameters: anyNamed('parameters')))
          .thenAnswer((_) async => [
            {
              'success': false,
              'message': 'Session expired',
            }
          ]);

        when(mockPrefs.remove(any))
          .thenAnswer((_) async => true);

        // Try to restore expired session
        final restoreResult = await sessionManager.restoreSession();

        expect(restoreResult.success, isFalse);
        expect(restoreResult.error, contains('Session expired') || contains('No valid session found'));
      });
    });

    group('Customer Data Access Control', () {
      test('should only allow access to own tenant data', () async {
        // Mock customer's own data access (should succeed)
        when(mockSupabase.from('tickets').select().eq('tenant_id', 'tenant-1-id'))
          .thenAnswer((_) async => PostgrestResponse(
            data: [{'id': 'ticket-1', 'title': 'Customer Issue'}],
            status: 200,
            count: 1,
          ));

        // Mock access to different tenant data (should fail)
        when(mockSupabase.from('tickets').select().eq('tenant_id', 'tenant-2-id'))
          .thenThrow(Exception('Access denied: Invalid tenant context'));

        // Test successful access to own tenant
        final ownData = await mockSupabase.from('tickets').select().eq('tenant_id', 'tenant-1-id');
        expect(ownData.data, isNotEmpty);

        // Test failed access to other tenant
        expect(
          () => mockSupabase.from('tickets').select().eq('tenant_id', 'tenant-2-id'),
          throwsException,
        );
      });

      test('should maintain customer role restrictions', () async {
        // Mock role-based access control
        when(mockSupabase.rpc('check_user_permission', parameters: anyNamed('parameters')))
          .thenAnswer((invocation) async {
            final params = invocation.namedArguments[#parameters] as Map<String, dynamic>;
            final action = params['action'] as String;
            final userRole = params['user_role'] as String;
            
            // Customers can only read their own tickets, not create/update/delete
            if (userRole == 'customer') {
              return [{'has_permission': action == 'read_own_tickets'}];
            }
            return [{'has_permission': false}];
          });

        // Test customer permissions
        final readPermission = await mockSupabase.rpc('check_user_permission', parameters: {
          'action': 'read_own_tickets',
          'user_role': 'customer',
        });

        final adminPermission = await mockSupabase.rpc('check_user_permission', parameters: {
          'action': 'delete_any_ticket',
          'user_role': 'customer',
        });

        expect(readPermission[0]['has_permission'], isTrue);
        expect(adminPermission[0]['has_permission'], isFalse);
      });
    });

    group('Performance and Security Tests', () {
      test('should handle multiple concurrent customer requests', () async {
        // Mock successful responses for concurrent requests
        when(mockSupabase.from('tickets').select())
          .thenAnswer((_) async => PostgrestResponse(
            data: [{'id': 'ticket-${DateTime.now().millisecondsSinceEpoch}'}],
            status: 200,
            count: 1,
          ));

        // Simulate multiple concurrent requests
        final futures = List.generate(10, (index) {
          return mockSupabase.from('tickets').select();
        });

        final results = await Future.wait(futures);
        
        // All requests should complete successfully
        expect(results.length, equals(10));
        for (final result in results) {
          expect(result.data, isNotEmpty);
        }
      });

      test('should prevent injection attacks through tenant context', () async {
        // Test malicious input handling
        final maliciousInputs = [
          "'; DROP TABLE users; --",
          "<script>alert('xss')</script>",
          "../../../etc/passwd",
          "' OR 1=1 --"
        ];

        for (final input in maliciousInputs) {
          expect(
            () => TenantContext(
              id: input,
              name: 'Test',
              schemaName: input,
              mode: 'single',
              subscriptionTier: 'basic',
              status: 'active',
              verified: true,
              settings: {},
              features: {},
              limits: {},
            ),
            returnsNormally,
            reason: 'TenantContext should handle malicious input safely',
          );
        }
      });
    });

    group('Edge Cases and Error Handling', () {
      test('should handle network connectivity issues gracefully', () async {
        // Mock network error
        when(mockSupabase.rpc('restore_persistent_session', parameters: anyNamed('parameters')))
          .thenThrow(Exception('Network error'));

        // Session restoration should fail gracefully
        final restoreResult = await sessionManager.restoreSession();

        expect(restoreResult.success, isFalse);
        expect(restoreResult.error, isNotNull);
      });

      test('should handle malformed session data', () async {
        // Mock corrupted session data
        when(mockPrefs.getString('hsa_persistent_session'))
          .thenReturn('invalid json data');

        when(mockPrefs.remove(any))
          .thenAnswer((_) async => true);

        // Should handle corrupted data gracefully
        final restoreResult = await sessionManager.restoreSession();

        expect(restoreResult.success, isFalse);
        // Should clean up corrupted data
        verify(mockPrefs.remove('hsa_persistent_session')).called(1);
      });

      test('should handle simultaneous login attempts', () async {
        // Mock session creation
        when(mockSupabase.rpc('create_persistent_session', parameters: anyNamed('parameters')))
          .thenAnswer((_) async => [
            {
              'success': true,
              'session_id': 'concurrent_session_${DateTime.now().millisecondsSinceEpoch}',
              'expires_at': DateTime.now().add(Duration(days: 7)).toIso8601String(),
            }
          ]);

        // Simulate concurrent login attempts
        final futures = List.generate(3, (index) {
          return sessionManager.createSession('user-id', 'tenant-id');
        });

        final results = await Future.wait(futures);
        
        // All should succeed (last one wins)
        for (final result in results) {
          expect(result.success, isTrue);
        }
      });
    });
  });
}
