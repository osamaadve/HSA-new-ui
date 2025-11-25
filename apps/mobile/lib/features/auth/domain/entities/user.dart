import 'package:equatable/equatable.dart';

/// User entity representing an authenticated user
class User extends Equatable {
  final String id;
  final String email;
  final String? name;
  final String? avatarUrl;
  final String? phone;
  final UserRole role;
  final UserStatus status;
  final DateTime? lastLogin;
  final DateTime createdAt;
  final DateTime updatedAt;
  final Map<String, dynamic>? settings;
  final String? teamId;

  const User({
    required this.id,
    required this.email,
    this.name,
    this.avatarUrl,
    this.phone,
    required this.role,
    required this.status,
    this.lastLogin,
    required this.createdAt,
    required this.updatedAt,
    this.settings,
    this.teamId,
  });

  /// Get display name (name or email)
  String get displayName => name ?? email;

  /// Get initials for avatar
  String get initials {
    if (name != null && name!.isNotEmpty) {
      final parts = name!.split(' ');
      if (parts.length >= 2) {
        return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
      }
      return name![0].toUpperCase();
    }
    return email[0].toUpperCase();
  }

  /// Check if user is active
  bool get isActive => status == UserStatus.active;

  /// Check if user has admin privileges
  bool get isAdmin => role == UserRole.systemAdmin || role == UserRole.supportManager;

  /// Check if user is support staff
  bool get isSupportStaff => role == UserRole.systemAdmin || 
                            role == UserRole.supportManager || 
                            role == UserRole.supportAgent;

  /// Check if user is customer
  bool get isCustomer => role == UserRole.customer;

  /// Copy with method for immutability
  User copyWith({
    String? id,
    String? email,
    String? name,
    String? avatarUrl,
    String? phone,
    UserRole? role,
    UserStatus? status,
    DateTime? lastLogin,
    DateTime? createdAt,
    DateTime? updatedAt,
    Map<String, dynamic>? settings,
    String? teamId,
  }) {
    return User(
      id: id ?? this.id,
      email: email ?? this.email,
      name: name ?? this.name,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      phone: phone ?? this.phone,
      role: role ?? this.role,
      status: status ?? this.status,
      lastLogin: lastLogin ?? this.lastLogin,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      settings: settings ?? this.settings,
      teamId: teamId ?? this.teamId,
    );
  }

  @override
  List<Object?> get props => [
        id,
        email,
        name,
        avatarUrl,
        phone,
        role,
        status,
        lastLogin,
        createdAt,
        updatedAt,
        settings,
        teamId,
      ];
}

/// User role enumeration
enum UserRole {
  customer,
  supportAgent,
  supportManager,
  systemAdmin,
}

/// Extension for UserRole
extension UserRoleExtension on UserRole {
  String get value {
    switch (this) {
      case UserRole.customer:
        return 'customer';
      case UserRole.supportAgent:
        return 'support_agent';
      case UserRole.supportManager:
        return 'support_manager';
      case UserRole.systemAdmin:
        return 'system_admin';
    }
  }

  String get displayName {
    switch (this) {
      case UserRole.customer:
        return 'Customer';
      case UserRole.supportAgent:
        return 'Support Agent';
      case UserRole.supportManager:
        return 'Support Manager';
      case UserRole.systemAdmin:
        return 'System Admin';
    }
  }

  static UserRole fromString(String value) {
    switch (value.toLowerCase()) {
      case 'customer':
        return UserRole.customer;
      case 'support_agent':
        return UserRole.supportAgent;
      case 'support_manager':
        return UserRole.supportManager;
      case 'system_admin':
        return UserRole.systemAdmin;
      default:
        return UserRole.customer;
    }
  }
}

/// User status enumeration
enum UserStatus {
  active,
  inactive,
  suspended,
}

/// Extension for UserStatus
extension UserStatusExtension on UserStatus {
  String get value {
    switch (this) {
      case UserStatus.active:
        return 'active';
      case UserStatus.inactive:
        return 'inactive';
      case UserStatus.suspended:
        return 'suspended';
    }
  }

  String get displayName {
    switch (this) {
      case UserStatus.active:
        return 'Active';
      case UserStatus.inactive:
        return 'Inactive';
      case UserStatus.suspended:
        return 'Suspended';
    }
  }

  static UserStatus fromString(String value) {
    switch (value.toLowerCase()) {
      case 'active':
        return UserStatus.active;
      case 'inactive':
        return UserStatus.inactive;
      case 'suspended':
        return UserStatus.suspended;
      default:
        return UserStatus.active;
    }
  }
}
