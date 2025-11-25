import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:io';

import '../bloc/tickets_bloc.dart';
import '../../domain/entities/ticket.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Page for creating a new support ticket
class CreateTicketPage extends StatefulWidget {
  const CreateTicketPage({super.key});

  @override
  State<CreateTicketPage> createState() => _CreateTicketPageState();
}

class _CreateTicketPageState extends State<CreateTicketPage> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  
  TicketPriority _selectedPriority = TicketPriority.medium;
  String? _selectedCategoryId;
  final List<String> _tags = [];
  final List<File> _attachments = [];
  final TextEditingController _tagController = TextEditingController();
  
  bool _isSubmitting = false;

  // Demo categories (in real app, this would come from API)
  final List<TicketCategory> _categories = [
    TicketCategory(id: '1', name: 'Technical Issue', icon: Icons.computer),
    TicketCategory(id: '2', name: 'Billing Question', icon: Icons.payment),
    TicketCategory(id: '3', name: 'Account Access', icon: Icons.lock),
    TicketCategory(id: '4', name: 'Feature Request', icon: Icons.lightbulb),
    TicketCategory(id: '5', name: 'Bug Report', icon: Icons.bug_report),
    TicketCategory(id: '6', name: 'General Support', icon: Icons.help),
  ];

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _tagController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Create New Ticket'),
        actions: [
          TextButton(
            onPressed: _isSubmitting ? null : _submitTicket,
            child: _isSubmitting
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Submit'),
          ),
        ],
      ),
      
      body: BlocListener<TicketsBloc, TicketsState>(
        listener: (context, state) {
          if (state is TicketsError) {
            setState(() {
              _isSubmitting = false;
            });
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: AppTheme.errorColor,
                behavior: SnackBarBehavior.floating,
              ),
            );
          } else if (state is TicketsLoaded) {
            // Ticket created successfully
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Ticket created successfully'),
                backgroundColor: AppTheme.successColor,
                behavior: SnackBarBehavior.floating,
              ),
            );
            context.go('/tickets');
          }
        },
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Title section
              _buildSectionTitle('Ticket Details'),
              const SizedBox(height: 16),
              
              // Title field
              TextFormField(
                controller: _titleController,
                decoration: const InputDecoration(
                  labelText: 'Title *',
                  hintText: 'Brief description of your issue',
                  prefixIcon: Icon(Icons.title),
                ),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) {
                    return 'Title is required';
                  }
                  if (value.trim().length < 5) {
                    return 'Title must be at least 5 characters';
                  }
                  return null;
                },
                textInputAction: TextInputAction.next,
                maxLength: 100,
              ),
              
              const SizedBox(height: 16),
              
              // Description field
              TextFormField(
                controller: _descriptionController,
                decoration: const InputDecoration(
                  labelText: 'Description *',
                  hintText: 'Provide detailed information about your issue',
                  prefixIcon: Icon(Icons.description),
                  alignLabelWithHint: true,
                ),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) {
                    return 'Description is required';
                  }
                  if (value.trim().length < 10) {
                    return 'Description must be at least 10 characters';
                  }
                  return null;
                },
                maxLines: 5,
                maxLength: 1000,
              ),
              
              const SizedBox(height: 32),
              
              // Priority section
              _buildSectionTitle('Priority Level'),
              const SizedBox(height: 16),
              _buildPrioritySelector(),
              
              const SizedBox(height: 32),
              
              // Category section
              _buildSectionTitle('Category'),
              const SizedBox(height: 16),
              _buildCategorySelector(),
              
              const SizedBox(height: 32),
              
              // Tags section
              _buildSectionTitle('Tags (Optional)'),
              const SizedBox(height: 8),
              Text(
                'Add relevant tags to help categorize your ticket',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Colors.grey[600],
                ),
              ),
              const SizedBox(height: 16),
              _buildTagsSection(),
              
              const SizedBox(height: 32),
              
              // Attachments section
              _buildSectionTitle('Attachments (Optional)'),
              const SizedBox(height: 8),
              Text(
                'Attach screenshots or files to help explain your issue',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Colors.grey[600],
                ),
              ),
              const SizedBox(height: 16),
              _buildAttachmentsSection(),
              
              const SizedBox(height: 48),
              
              // Submit button
              SizedBox(
                height: 48,
                child: ElevatedButton(
                  onPressed: _isSubmitting ? null : _submitTicket,
                  child: _isSubmitting
                      ? const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                            SizedBox(width: 12),
                            Text('Creating Ticket...'),
                          ],
                        )
                      : const Text('Create Ticket'),
                ),
              ),
              
              const SizedBox(height: 16),
              
              // Help text
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surface,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Theme.of(context).dividerColor),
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
                          'Tips for better support',
                          style: Theme.of(context).textTheme.labelMedium?.copyWith(
                            color: Theme.of(context).colorScheme.primary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      '• Be specific about what you were trying to do\n'
                      '• Include error messages if any\n'
                      '• Attach screenshots when helpful\n'
                      '• Choose the appropriate priority level',
                      style: TextStyle(fontSize: 12),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Build section title
  Widget _buildSectionTitle(String title) {
    return Text(
      title,
      style: Theme.of(context).textTheme.titleMedium?.copyWith(
        fontWeight: FontWeight.w600,
      ),
    );
  }

  /// Build priority selector
  Widget _buildPrioritySelector() {
    return Column(
      children: TicketPriority.values.map((priority) {
        Color color;
        IconData icon;
        String description;
        
        switch (priority) {
          case TicketPriority.low:
            color = AppTheme.successColor;
            icon = Icons.keyboard_arrow_down;
            description = 'General questions, minor issues';
            break;
          case TicketPriority.medium:
            color = AppTheme.warningColor;
            icon = Icons.remove;
            description = 'Standard support requests';
            break;
          case TicketPriority.high:
            color = Colors.orange;
            icon = Icons.keyboard_arrow_up;
            description = 'Urgent issues affecting work';
            break;
          case TicketPriority.critical:
            color = AppTheme.errorColor;
            icon = Icons.priority_high;
            description = 'System down, blocking issues';
            break;
        }
        
        final isSelected = _selectedPriority == priority;
        
        return Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Card(
            elevation: isSelected ? 4 : 1,
            color: isSelected 
                ? color.withOpacity(0.1)
                : null,
            child: InkWell(
              onTap: () {
                setState(() {
                  _selectedPriority = priority;
                });
              },
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: color.withOpacity(0.1),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: color.withOpacity(0.3)),
                      ),
                      child: Icon(icon, color: color, size: 20),
                    ),
                    
                    const SizedBox(width: 16),
                    
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            priority.displayName,
                            style: Theme.of(context).textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w600,
                              color: isSelected ? color : null,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            description,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    
                    if (isSelected)
                      Icon(Icons.check_circle, color: color),
                  ],
                ),
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  /// Build category selector
  Widget _buildCategorySelector() {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: 1.5,
      ),
      itemCount: _categories.length,
      itemBuilder: (context, index) {
        final category = _categories[index];
        final isSelected = _selectedCategoryId == category.id;
        
        return Card(
          elevation: isSelected ? 4 : 1,
          color: isSelected 
              ? Theme.of(context).colorScheme.primaryContainer
              : null,
          child: InkWell(
            onTap: () {
              setState(() {
                _selectedCategoryId = category.id;
              });
            },
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    category.icon,
                    size: 32,
                    color: isSelected 
                        ? Theme.of(context).colorScheme.primary
                        : Colors.grey[600],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    category.name,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      fontWeight: isSelected ? FontWeight.w600 : null,
                      color: isSelected 
                          ? Theme.of(context).colorScheme.primary
                          : null,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  /// Build tags section
  Widget _buildTagsSection() {
    return Column(
      children: [
        // Tag input
        Row(
          children: [
            Expanded(
              child: TextFormField(
                controller: _tagController,
                decoration: const InputDecoration(
                  hintText: 'Enter tag name',
                  prefixIcon: Icon(Icons.tag),
                ),
                onFieldSubmitted: _addTag,
              ),
            ),
            const SizedBox(width: 8),
            IconButton(
              onPressed: () => _addTag(_tagController.text),
              icon: const Icon(Icons.add),
            ),
          ],
        ),
        
        const SizedBox(height: 12),
        
        // Tags display
        if (_tags.isNotEmpty)
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: _tags.map((tag) => Chip(
              label: Text(tag),
              deleteIcon: const Icon(Icons.close, size: 16),
              onDeleted: () {
                setState(() {
                  _tags.remove(tag);
                });
              },
              backgroundColor: Theme.of(context).colorScheme.surface,
              side: BorderSide(color: Theme.of(context).dividerColor),
            )).toList(),
          ),
      ],
    );
  }

  /// Build attachments section
  Widget _buildAttachmentsSection() {
    return Column(
      children: [
        // Attachment buttons
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => _pickImage(ImageSource.camera),
                icon: const Icon(Icons.camera_alt),
                label: const Text('Take Photo'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => _pickImage(ImageSource.gallery),
                icon: const Icon(Icons.photo_library),
                label: const Text('Choose Photo'),
              ),
            ),
          ],
        ),
        
        const SizedBox(height: 12),
        
        // Attachments display
        if (_attachments.isNotEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.surface,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Theme.of(context).dividerColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Attachments (${_attachments.length})',
                  style: Theme.of(context).textTheme.labelMedium,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _attachments.asMap().entries.map((entry) {
                    final index = entry.key;
                    final file = entry.value;
                    
                    return Stack(
                      children: [
                        Container(
                          width: 60,
                          height: 60,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(8),
                            image: DecorationImage(
                              image: FileImage(file),
                              fit: BoxFit.cover,
                            ),
                          ),
                        ),
                        Positioned(
                          top: -4,
                          right: -4,
                          child: IconButton(
                            onPressed: () {
                              setState(() {
                                _attachments.removeAt(index);
                              });
                            },
                            icon: const Icon(Icons.close),
                            iconSize: 16,
                            style: IconButton.styleFrom(
                              backgroundColor: Colors.red,
                              foregroundColor: Colors.white,
                              minimumSize: const Size(24, 24),
                            ),
                          ),
                        ),
                      ],
                    );
                  }).toList(),
                ),
              ],
            ),
          ),
      ],
    );
  }

  /// Add tag to list
  void _addTag(String tag) {
    final trimmedTag = tag.trim();
    if (trimmedTag.isNotEmpty && !_tags.contains(trimmedTag)) {
      setState(() {
        _tags.add(trimmedTag);
      });
      _tagController.clear();
    }
  }

  /// Pick image from camera or gallery
  Future<void> _pickImage(ImageSource source) async {
    final picker = ImagePicker();
    final pickedFile = await picker.pickImage(source: source);
    
    if (pickedFile != null) {
      final file = File(pickedFile.path);
      
      // Check file size
      final fileSizeInBytes = await file.length();
      final fileSizeInMB = fileSizeInBytes / (1024 * 1024);
      
      if (fileSizeInMB > AppConfig.maxFileUploadSizeMB) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('File size exceeds ${AppConfig.maxFileUploadSizeMB}MB limit'),
            backgroundColor: AppTheme.warningColor,
          ),
        );
        return;
      }
      
      setState(() {
        _attachments.add(file);
      });
    }
  }

  /// Submit ticket
  void _submitTicket() {
    if (!_formKey.currentState!.validate()) {
      return;
    }
    
    if (_selectedCategoryId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please select a category'),
          backgroundColor: AppTheme.warningColor,
        ),
      );
      return;
    }
    
    setState(() {
      _isSubmitting = true;
    });
    
    final currentUser = context.read<AuthBloc>().currentUser;
    
    // Create ticket
    context.read<TicketsBloc>().add(
      TicketsCreateRequested(
        title: _titleController.text.trim(),
        description: _descriptionController.text.trim(),
        priority: _selectedPriority,
        categoryId: _selectedCategoryId!,
        tags: _tags,
        customerId: currentUser?.id ?? '',
        attachments: _attachments,
      ),
    );
  }
}

/// Data class for ticket categories
class TicketCategory {
  final String id;
  final String name;
  final IconData icon;

  TicketCategory({
    required this.id,
    required this.name,
    required this.icon,
  });
}
