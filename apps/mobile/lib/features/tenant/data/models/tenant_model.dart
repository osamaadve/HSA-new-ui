import 'package:flutter/material.dart';
import '../../domain/entities/tenant.dart';

/// Tenant model for data layer
class TenantModel extends Tenant {
  const TenantModel({
    required super.id,
    required super.name,
    required super.domain,
    required super.subdomain,
    super.logo,
    super.description,
    super.settings,
    super.branding,
    super.isActive = true,
    required super.createdAt,
    required super.updatedAt,
  });

  /// Create from JSON
  factory TenantModel.fromJson(Map<String, dynamic> json) {
    return TenantModel(
      id: json['id'] as String,
      name: json['name'] as String,
      domain: json['domain'] as String,
      subdomain: json['subdomain'] as String,
      logo: json['logo'] as String?,
      description: json['description'] as String?,
      settings: json['settings'] as Map<String, dynamic>?,
      branding: json['branding'] as Map<String, dynamic>?,
      isActive: json['is_active'] as bool? ?? true,
      createdAt: DateTime.parse(json['created_at'] as String),
      updatedAt: DateTime.parse(json['updated_at'] as String),
    );
  }

  /// Convert to JSON
  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'domain': domain,
      'subdomain': subdomain,
      'logo': logo,
      'description': description,
      'settings': settings,
      'branding': branding,
      'is_active': isActive,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  /// Create from Tenant entity
  factory TenantModel.fromEntity(Tenant tenant) {
    return TenantModel(
      id: tenant.id,
      name: tenant.name,
      domain: tenant.domain,
      subdomain: tenant.subdomain,
      logo: tenant.logo,
      description: tenant.description,
      settings: tenant.settings,
      branding: tenant.branding,
      isActive: tenant.isActive,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
    );
  }

  /// Copy with method
  TenantModel copyWith({
    String? id,
    String? name,
    String? domain,
    String? subdomain,
    String? logo,
    String? description,
    Map<String, dynamic>? settings,
    Map<String, dynamic>? branding,
    bool? isActive,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return TenantModel(
      id: id ?? this.id,
      name: name ?? this.name,
      domain: domain ?? this.domain,
      subdomain: subdomain ?? this.subdomain,
      logo: logo ?? this.logo,
      description: description ?? this.description,
      settings: settings ?? this.settings,
      branding: branding ?? this.branding,
      isActive: isActive ?? this.isActive,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
