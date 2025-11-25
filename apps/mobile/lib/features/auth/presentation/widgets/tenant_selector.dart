import 'package:flutter/material.dart';

import '../../../../core/config/app_config.dart';

/// Widget for selecting tenant/organization
class TenantSelector extends StatefulWidget {
  final Function(String) onTenantSelected;

  const TenantSelector({
    super.key,
    required this.onTenantSelected,
  });

  @override
  State<TenantSelector> createState() => _TenantSelectorState();
}

class _TenantSelectorState extends State<TenantSelector> {
  final _controller = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  String? _selectedTenant;
  bool _isCustomDomain = false;

  // Demo tenant options (in a real app, this might come from an API)
  final List<TenantOption> _predefinedTenants = [
    TenantOption(
      domain: 'acme-corp',
      displayName: 'Acme Corporation',
      description: 'Enterprise Solutions',
      logoUrl: null,
    ),
    TenantOption(
      domain: 'tech-startup',
      displayName: 'Tech Startup Inc',
      description: 'Innovation Hub',
      logoUrl: null,
    ),
    TenantOption(
      domain: 'healthcare-plus',
      displayName: 'Healthcare Plus',
      description: 'Medical Services',
      logoUrl: null,
    ),
  ];

  @override
  void initState() {
    super.initState();
    
    // Set default tenant if configured
    if (AppConfig.defaultTenantDomain.isNotEmpty) {
      _selectedTenant = AppConfig.defaultTenantDomain;
      _controller.text = AppConfig.defaultTenantDomain;
      widget.onTenantSelected(_selectedTenant!);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Predefined tenant options
          if (_predefinedTenants.isNotEmpty && !_isCustomDomain) ...[
            Text(
              'Select your organization:',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            
            const SizedBox(height: 16),
            
            ...._predefinedTenants.map((tenant) => _buildTenantCard(tenant)),
            
            const SizedBox(height: 24),
            
            // Custom domain option
            TextButton.icon(
              onPressed: () {
                setState(() {
                  _isCustomDomain = true;
                  _selectedTenant = null;
                });
              },
              icon: const Icon(Icons.add),
              label: const Text('Enter custom domain'),
            ),
          ],
          
          // Custom domain input
          if (_isCustomDomain || _predefinedTenants.isEmpty) ...[
            if (_predefinedTenants.isNotEmpty) ...[
              Row(
                children: [
                  IconButton(
                    onPressed: () {
                      setState(() {
                        _isCustomDomain = false;
                        _selectedTenant = null;
                        _controller.clear();
                      });
                    },
                    icon: const Icon(Icons.arrow_back),
                  ),
                  Text(
                    'Enter your organization domain:',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ],
              ),
            ] else ...[
              Text(
                'Enter your organization domain:',
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ],
            
            const SizedBox(height: 16),
            
            TextFormField(
              controller: _controller,
              keyboardType: TextInputType.url,
              textInputAction: TextInputAction.done,
              decoration: const InputDecoration(
                labelText: 'Organization Domain',
                hintText: 'your-company',
                prefixIcon: Icon(Icons.domain),
                suffixText: '.support.com',
              ),
              validator: _validateDomain,
              onChanged: (value) {
                if (value.isNotEmpty && _formKey.currentState?.validate() == true) {
                  setState(() {
                    _selectedTenant = value.trim().toLowerCase();
                  });
                  widget.onTenantSelected(_selectedTenant!);
                } else {
                  setState(() {
                    _selectedTenant = null;
                  });
                }
              },
            ),
            
            const SizedBox(height: 16),
            
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                  color: Theme.of(context).dividerColor,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        Icons.info_outline,
                        size: 16,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'Domain Format',
                        style: Theme.of(context).textTheme.labelMedium?.copyWith(
                          color: Theme.of(context).colorScheme.primary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    '• Use only lowercase letters, numbers, and hyphens\n'
                    '• Must start and end with a letter or number\n'
                    '• Example: acme-corp, tech-startup, my-company',
                    style: TextStyle(fontSize: 12),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  /// Build tenant card for predefined options
  Widget _buildTenantCard(TenantOption tenant) {
    final isSelected = _selectedTenant == tenant.domain;
    
    return Card(
      elevation: isSelected ? 4 : 1,
      color: isSelected 
          ? Theme.of(context).colorScheme.primaryContainer
          : null,
      child: InkWell(
        onTap: () {
          setState(() {
            _selectedTenant = tenant.domain;
          });
          widget.onTenantSelected(tenant.domain);
        },
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              // Logo placeholder
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.primary,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: tenant.logoUrl != null
                    ? ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.network(
                          tenant.logoUrl!,
                          fit: BoxFit.cover,
                        ),
                      )
                    : Icon(
                        Icons.business,
                        color: Theme.of(context).colorScheme.onPrimary,
                      ),
              ),
              
              const SizedBox(width: 16),
              
              // Tenant info
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tenant.displayName,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (tenant.description.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        tenant.description,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      '@${tenant.domain}',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.primary,
                        fontFamily: 'monospace',
                      ),
                    ),
                  ],
                ),
              ),
              
              // Selection indicator
              if (isSelected)
                Icon(
                  Icons.check_circle,
                  color: Theme.of(context).colorScheme.primary,
                ),
            ],
          ),
        ),
      ),
    );
  }

  /// Validate domain format
  String? _validateDomain(String? value) {
    if (value == null || value.isEmpty) {
      return 'Domain is required';
    }
    
    final domain = value.trim().toLowerCase();
    
    // Check format
    final domainRegex = RegExp(r'^[a-z0-9]([a-z0-9-]*[a-z0-9])?$');
    if (!domainRegex.hasMatch(domain)) {
      return 'Invalid domain format';
    }
    
    // Check length
    if (domain.length < 2 || domain.length > 63) {
      return 'Domain must be 2-63 characters';
    }
    
    return null;
  }
}

/// Data class for tenant options
class TenantOption {
  final String domain;
  final String displayName;
  final String description;
  final String? logoUrl;

  TenantOption({
    required this.domain,
    required this.displayName,
    required this.description,
    this.logoUrl,
  });
}
